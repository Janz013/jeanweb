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

describe('Private vehicles', () => {
  const VEHICLES = [{ name: 'Sedan (up to 3)', price: '3500' }, { name: 'Van (up to 12)', price: '6000' }];

  test('staff list vehicles; the cheapest becomes the "from" private price; ids stay when saved again', async () => {
    const t = await newTour({ offersPrivate: true, privateVehicles: VEHICLES });
    expect(t.status).toBe(201);
    const v = t.body.data.privateVehicles;
    expect(v.map((x) => [x.name, x.price])).toEqual([['Sedan (up to 3)', '3500.00'], ['Van (up to 12)', '6000.00']]);
    expect(v.every((x) => /^[A-Za-z0-9_-]{4,16}$/.test(x.id))).toBe(true);
    expect(t.body.data).toMatchObject({ offersPrivate: true, privatePrice: '3500.00' });

    const again = await admin.patch(`/api/admin/tours/${t.body.data.id}`).send({ privateVehicles: [{ ...v[1], price: '6500' }, v[0]] });
    expect(again.status).toBe(200);
    expect(again.body.data.privateVehicles).toEqual([{ id: v[1].id, name: 'Van (up to 12)', price: '6500.00' }, v[0]]);

    const dup = await newTour({ offersPrivate: true, privateVehicles: [VEHICLES[0], VEHICLES[0]] });
    expect(dup.status).toBe(422);
  });

  test('a private group must choose a vehicle and pays its price once, whatever the group size', async () => {
    const t = (await newTour({ offersPrivate: true, privateVehicles: VEHICLES })).body.data;
    const van = t.privateVehicles[1];
    const sch = await newSchedule({ packageId: t.id });
    const mail = captureEmails();
    try {
      const none = await book(sch, { tourType: 'PRIVATE' });
      expect(none.status).toBe(422);
      expect(none.body.errors[0].field).toBe('vehicleId');
      expect((await book(sch, { tourType: 'PRIVATE', vehicleId: 'nope1234' })).status).toBe(422);

      const ok = await book(sch, { tourType: 'PRIVATE', vehicleId: van.id });
      expect(ok.status).toBe(201);
      expect(ok.body.data.booking).toMatchObject({ tourType: 'PRIVATE', perVehicle: true, vehicleName: 'Van (up to 12)', unitPrice: '6000.00', totalAmount: '6000.00' });

      // Joiners are not affected by the vehicles.
      expect((await book(sch)).body.data.booking).toMatchObject({ tourType: 'JOINERS', vehicleName: null, totalAmount: '5000.00' });

      await flush();
      const email = mail.sent.find((m) => m.subject.includes(ok.body.data.booking.referenceNo));
      expect(email.html).toContain('Van (up to 12)');
    } finally {
      mail.restore();
    }
  });

  test('each tour in a trip can have its own vehicle', async () => {
    const t = (await newTour({ offersPrivate: true, privateVehicles: VEHICLES })).body.data;
    const sch = await newSchedule({ packageId: t.id });
    const res = await request(app)
      .post('/api/bookings/trips')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ acceptTerms: true, contact: { name: 'Vee Hicle', email: 'vehicle@e2e.example.com', phone: '+639171234567' }, items: [{ scheduleId: sch.id, numTravelers: 2, tourType: 'PRIVATE', vehicleId: t.privateVehicles[0].id }] });
    expect(res.status).toBe(201);
    const row = await prisma.booking.findFirst({ where: { trip: { referenceNo: res.body.data.trip.referenceNo } } });
    expect([row.vehicleName, row.unitPrice.toFixed(2), row.totalAmount.toFixed(2)]).toEqual(['Sedan (up to 3)', '3500.00', '3500.00']);
  });
});
