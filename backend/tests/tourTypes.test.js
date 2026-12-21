/** Private or joiners: which a tour offers, what each costs, and what a reservation records. */
const crypto = require('crypto');
const { request, app, prisma, ADMIN, loginAs, unique, seededPackage, newSchedule, bookingBody, captureEmails, flush } = require('./helpers');

let admin;
let refs;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
  const pkg = await seededPackage();
  refs = { destinationId: pkg.destinationId, categoryId: pkg.categoryId };
});

const newTour = (extra) => admin.post('/api/admin/tours').send({ title: unique('Type tour '), ...refs, price: '2500', durationDays: 1, dailyDepartures: false, ...extra });
const book = (sch, extra = {}) => request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 2, { travelers: undefined, ...extra }));

describe('Tour settings: joiners and/or private', () => {
  test('a private tour needs its own price, and a tour must offer at least one', async () => {
    const noPrice = await newTour({ offersPrivate: true });
    expect(noPrice.status).toBe(422);
    expect(noPrice.body.errors[0].field).toBe('privatePrice');

    const neither = await newTour({ offersJoiners: false, offersPrivate: false });
    expect(neither.status).toBe(422);
    expect(neither.body.errors[0].field).toBe('offersJoiners');
  });

  test('both: the public tour page shows the joiners and the private price', async () => {
    const t = await newTour({ offersPrivate: true, privatePrice: '4000' });
    expect(t.status).toBe(201);
    const pub = await request(app).get(`/api/tours/${t.body.data.slug}`);
    expect(pub.body.data).toMatchObject({ price: '2500.00', offersJoiners: true, offersPrivate: true, privatePrice: '4000.00' });
  });

  test('private only: its "from" price is the private price', async () => {
    const t = await newTour({ offersJoiners: false, offersPrivate: true, privatePrice: '5200' });
    expect(t.status).toBe(201);
    expect(t.body.data).toMatchObject({ price: '5200.00', offersJoiners: false, offersPrivate: true });
  });
});

describe('Reservations', () => {
  test('joiners pay the per-person price (or the date price); private pays the private price', async () => {
    const t = (await newTour({ offersPrivate: true, privatePrice: '4000' })).body.data;
    const sch = await newSchedule({ packageId: t.id, price: '2200' });
    const mail = captureEmails();
    try {
      const joiners = await book(sch);
      expect(joiners.status).toBe(201);
      expect(joiners.body.data.booking).toMatchObject({ tourType: 'JOINERS', unitPrice: '2200.00', totalAmount: '4400.00' });

      const priv = await book(sch, { tourType: 'PRIVATE' });
      expect(priv.status).toBe(201);
      expect(priv.body.data.booking).toMatchObject({ tourType: 'PRIVATE', unitPrice: '4000.00', totalAmount: '8000.00' });

      await flush();
      const email = mail.sent.find((m) => m.subject.includes(priv.body.data.booking.referenceNo));
      expect(email.html).toContain('Private tour');
    } finally {
      mail.restore();
    }
  });

  test('a type the tour does not offer is refused', async () => {
    const joinersOnly = await newSchedule(); // the seeded tour offers joiners only
    const res = await book(joinersOnly, { tourType: 'PRIVATE' });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('tourType');

    const t = (await newTour({ offersJoiners: false, offersPrivate: true, privatePrice: '5200' })).body.data;
    const sch = await newSchedule({ packageId: t.id });
    expect((await book(sch, { tourType: 'JOINERS' })).status).toBe(422);
    // Left out, the reservation takes what the tour offers.
    const auto = await book(sch);
    expect(auto.body.data.booking).toMatchObject({ tourType: 'PRIVATE', unitPrice: '5200.00' });
  });

  test('a private group does not block joiners on the same date', async () => {
    const t = (await newTour({ offersPrivate: true, privatePrice: '4000' })).body.data;
    const sch = await newSchedule({ packageId: t.id });
    expect((await book(sch, { tourType: 'PRIVATE' })).status).toBe(201);
    expect((await book(sch)).status).toBe(201);
  });

  test('each tour in a trip has its own type', async () => {
    const t = (await newTour({ offersPrivate: true, privatePrice: '4000' })).body.data;
    const [a, b] = [await newSchedule({ packageId: t.id }), await newSchedule({ packageId: t.id, daysAhead: 12 })];
    const res = await request(app)
      .post('/api/bookings/trips')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ contact: { name: 'Ana Reyes', email: 'ana@example.com', phone: '09171234567' }, acceptTerms: true, items: [{ scheduleId: a.id, numTravelers: 2, tourType: 'PRIVATE' }, { scheduleId: b.id, numTravelers: 1 }] });
    expect(res.status).toBe(201);
    const trip = await prisma.trip.findUnique({ where: { referenceNo: res.body.data.trip.referenceNo } });
    const rows = await prisma.booking.findMany({ where: { tripId: trip.id }, orderBy: { travelDate: 'asc' } });
    expect(rows.map((r) => [r.tourType, r.unitPrice.toFixed(2)])).toEqual([['PRIVATE', '4000.00'], ['JOINERS', '2500.00']]);
  });
});
