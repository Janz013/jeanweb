/** Guests from another agency: staff add them, no amounts are tracked, and they can review after the tour. */
const { request, app, prisma, ADMIN, loginAs, seededPackage, unique, captureEmails, flush, today, addDays, ymdOf } = require('./helpers');

let admin;
let base;
let tour;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
  base = await seededPackage();
  const res = await admin.post('/api/admin/tours').send({ title: unique('Partner tour '), destinationId: base.destinationId, categoryId: base.categoryId, price: '1500', durationDays: 1, status: 'ACTIVE', dailyDepartures: false });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  tour = res.body.data;
});
afterAll(async () => {
  await flush();
  await prisma.$disconnect();
});

const agency = 'Island Hoppers Travel';
const addGuest = (extra = {}) =>
  admin.post('/api/admin/bookings/partner').send({ partnerAgency: agency, tourPackageId: tour.id, travelDate: ymdOf(addDays(today(), -1)), numTravelers: 3, contact: { name: 'Lena Fischer' }, ...extra });

test('adds a guest from another agency with no amounts and no emails, on a closed departure', async () => {
  const mail = captureEmails();
  try {
    const res = await addGuest();
    expect(res.status).toBe(201);
    const b = await prisma.booking.findUnique({ where: { id: res.body.data.id }, include: { schedule: true, statusHistory: true } });
    expect(b).toMatchObject({ status: 'CONFIRMED', partnerAgency: agency, contactEmail: null, contactPhone: '', numTravelers: 3, termsAcceptedAt: null });
    expect(Number(b.totalAmount)).toBe(0);
    // A date with no departure gets one that stays closed to website bookings.
    expect(b.schedule).toMatchObject({ status: 'CLOSED', reservedSlots: 3 });
    expect(b.statusHistory[0].remarks).toBe(`Added by staff: guest of ${agency}`);

    const detail = await admin.get(`/api/admin/bookings/${b.id}`);
    expect(detail.body.data.partnerAgency).toBe(agency);
    // It shows on the departure list.
    const list = await admin.get('/api/admin/schedules').query({ tourPackageId: tour.id });
    expect(list.body.data.map((s) => s.id)).toContain(b.scheduleId);

    // No payments for them.
    const pay = await admin.post(`/api/admin/bookings/${b.id}/payments`).send({ amount: '100', method: 'CASH', paymentDate: ymdOf(today()) });
    expect(pay.status).toBe(409);
    // A review link only after the tour.
    expect((await admin.post(`/api/admin/bookings/${b.id}/review-link`)).status).toBe(409);

    expect((await admin.patch(`/api/admin/bookings/${b.id}/status`).send({ status: 'COMPLETED' })).status).toBe(200);
    await flush();
    expect(mail.sent).toHaveLength(0); // no email address

    // The group's review link: the same link every time, for all 3 travelers.
    const link = await admin.post(`/api/admin/bookings/${b.id}/review-link`);
    expect(link.status).toBe(200);
    expect(link.body.data).toMatchObject({ reviews: 0, travelers: 3 });
    expect(link.body.data.url).toMatch(/\/review\/[\w-]{20,}$/);
    expect((await admin.post(`/api/admin/bookings/${b.id}/review-link`)).body.data.url).toBe(link.body.data.url);
    const key = link.body.data.url.split('/review/')[1];
    const page = await request(app).get(`/api/review-link/${key}`);
    expect(page.status).toBe(200);
    expect(page.body.data).toMatchObject({ mode: 'BOOKING', tour: { id: tour.id }, travelers: 3, reviewed: 0 });
    // The link opens only the review form: nothing about the reservation itself.
    expect(JSON.stringify(page.body)).not.toMatch(/Lena|referenceNo|contact/);

    const send = (name) => request(app).post(`/api/review-link/${key}/reviews`).send({ rating: 5, reviewerName: name, comment: 'Lovely tour' });
    for (const name of ['Lena Fischer', 'Jonas Fischer', 'Mia Fischer']) expect((await send(name)).status).toBe(201);
    const reviews = await prisma.review.findMany({ where: { bookingId: b.id }, orderBy: { id: 'asc' } });
    expect(reviews.map((r) => r.reviewerName)).toEqual(['Lena Fischer', 'Jonas Fischer', 'Mia Fischer']);
    expect(reviews[0]).toMatchObject({ status: 'PENDING', tourPackageId: tour.id, viaLink: false });
    // One review per traveler: a fourth is refused, and staff are told everyone reviewed.
    const fourth = await send('Someone Else');
    expect(fourth.status).toBe(409);
    expect(fourth.body.message).toMatch(/All 3 travelers/);
    expect((await admin.post(`/api/admin/bookings/${b.id}/review-link`)).status).toBe(409);
  } finally {
    mail.restore();
  }
});

test('a guest with an email gets only the "Completed" email, with a button to review', async () => {
  const mail = captureEmails();
  try {
    const email = `${unique('lena')}@e2e.example.com`;
    const res = await addGuest({ contact: { name: 'Lena Fischer', email, phone: '09171234567' }, travelDate: ymdOf(today()) });
    expect(res.status).toBe(201);
    const id = res.body.data.id;
    await flush();
    expect(mail.sent).toHaveLength(0);

    expect((await admin.patch(`/api/admin/bookings/${id}/status`).send({ status: 'COMPLETED' })).status).toBe(200);
    await flush();
    expect(mail.sent).toHaveLength(1);
    const msg = mail.sent[0];
    expect(msg.to).toBe(email);
    expect(msg.html).toContain('Leave a review');
    expect(msg.html).toContain(`Booked through`);
    expect(msg.html).not.toContain('Total');
    // The group's review link, to share with everyone who joined.
    expect(msg.html).toContain('share this link with everyone who joined');
    const key = msg.html.match(/https?:\/\/[^"]*\/review\/([\w-]+)/)[1];
    expect((await request(app).get(`/api/review-link/${key}`)).body.data).toMatchObject({ mode: 'BOOKING', travelers: 3 });
  } finally {
    mail.restore();
  }
});

test('joins an existing departure, and a cancelled guest is not emailed', async () => {
  const date = addDays(today(), 5);
  const open = await prisma.tourSchedule.create({ data: { tourPackageId: tour.id, departureDate: date, departureTime: '08:00', maxCapacity: 10 } });
  const mail = captureEmails();
  try {
    const res = await addGuest({ travelDate: ymdOf(date), contact: { name: 'Sam Lee', email: `${unique('sam')}@e2e.example.com` } });
    expect(res.status).toBe(201);
    const b = await prisma.booking.findUnique({ where: { id: res.body.data.id }, include: { schedule: true } });
    expect(b.scheduleId).toBe(open.id);
    expect(b.schedule).toMatchObject({ status: 'OPEN', reservedSlots: 3 });

    expect((await admin.patch(`/api/admin/bookings/${b.id}/status`).send({ status: 'CANCELLED', remarks: 'Agency cancelled' })).status).toBe(200);
    await flush();
    expect(mail.sent).toHaveLength(0);
    expect((await prisma.tourSchedule.findUnique({ where: { id: open.id } })).reservedSlots).toBe(0);
  } finally {
    mail.restore();
  }
});

test('on a daily tour the guest joins that day’s departure, at one of its times', async () => {
  const res = await admin.post('/api/admin/tours').send({ title: unique('Daily partner tour '), destinationId: base.destinationId, categoryId: base.categoryId, price: '1500', durationDays: 1, status: 'ACTIVE', dailyDepartures: true, dailyDepartureTime: '07:30', dailyCapacity: 20 });
  expect(res.status).toBe(201);
  const daily = res.body.data;
  const date = addDays(today(), 4);
  const auto = await prisma.tourSchedule.findFirst({ where: { tourPackageId: daily.id, departureDate: date } });
  expect(auto).toMatchObject({ status: 'OPEN', auto: true });
  const added = await addGuest({ tourPackageId: daily.id, travelDate: ymdOf(date) });
  expect(added.status).toBe(201);
  expect((await prisma.booking.findUnique({ where: { id: added.body.data.id } })).scheduleId).toBe(auto.id);
  // A time the tour does not run at is refused (it would otherwise switch the date off for the website).
  expect((await addGuest({ tourPackageId: daily.id, travelDate: ymdOf(date), departureTime: '09:00' })).status).toBe(422);
});

test('checks the details', async () => {
  expect((await addGuest({ travelDate: ymdOf(addDays(today(), -120)) })).status).toBe(422);
  expect((await addGuest({ partnerAgency: '' })).status).toBe(422);
  expect((await addGuest({ contact: { name: 'X', email: 'not-an-email' } })).status).toBe(422);
  expect((await addGuest({ tourType: 'PRIVATE' })).status).toBe(422); // this tour has no private option
  const agencies = await admin.get('/api/admin/partner-agencies');
  expect(agencies.body.data).toContain(agency);
  // A guest without an email is not listed as a customer.
  const customers = await admin.get('/api/admin/customers').query({ q: 'Lena Fischer', limit: 100 });
  expect(customers.body.data.every((c) => c.email)).toBe(true);
});
