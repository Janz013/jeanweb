const crypto = require('crypto');
const { request, app, prisma, ADMIN, unique, loginAs, newStaff, newSchedule, bookingBody } = require('./helpers');
const privacy = require('../src/services/privacyService');

let admin;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
});

const book = async (sch, email, extra = {}) => {
  const res = await request(app)
    .post('/api/bookings')
    .set('Idempotency-Key', crypto.randomUUID())
    .send(bookingBody(sch, 2, { travelers: undefined, contact: { name: 'Maria Privacy', email, phone: '09171234567' }, meetingPlace: 'Hotel Rosa', specialRequests: 'Vegetarian', ...extra }));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data;
};

describe('Consent to the Terms and Privacy Policy', () => {
  it('requires the customer to agree, and records when they did', async () => {
    const sch = await newSchedule();
    const refused = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 1, { acceptTerms: undefined }));
    expect(refused.status).toBe(422);
    expect(refused.body.errors.map((e) => e.field)).toContain('acceptTerms');
    expect((await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 1, { acceptTerms: false }))).status).toBe(422);

    const { booking } = await book(sch, `${unique('consent')}@example.com`);
    const row = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(row.termsAcceptedAt).toBeInstanceOf(Date);
    const detail = await admin.get(`/api/admin/bookings/${booking.id}`);
    expect(detail.body.data.termsAcceptedAt).toBeTruthy();
  });

  it('requires consent for several tours in one checkout too', async () => {
    const sch = await newSchedule();
    const body = { contact: { name: 'Lito Trip', email: `${unique('trip')}@example.com`, phone: '09171234567' }, items: [{ scheduleId: sch.id, numTravelers: 1 }] };
    expect((await request(app).post('/api/bookings/trips').set('Idempotency-Key', crypto.randomUUID()).send(body)).status).toBe(422);
    const ok = await request(app).post('/api/bookings/trips').set('Idempotency-Key', crypto.randomUUID()).send({ ...body, acceptTerms: true });
    expect(ok.status).toBe(201);
    expect((await prisma.trip.findUnique({ where: { referenceNo: ok.body.data.trip.referenceNo } })).termsAcceptedAt).toBeInstanceOf(Date);
  });
});

describe('Erasing a customer’s personal details', () => {
  it('is refused while the customer has an active reservation, and only admins can do it', async () => {
    const email = `${unique('active')}@example.com`;
    const { booking } = await book(await newSchedule(), email);
    const staff = await newStaff();
    expect((await staff.post('/api/admin/customers/erase').send({ email, confirm: true })).status).toBe(403);
    expect((await admin.post('/api/admin/customers/erase').send({ email })).status).toBe(422); // must confirm
    const blocked = await admin.post('/api/admin/customers/erase').send({ email, confirm: true });
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toContain(booking.referenceNo);
  });

  it('erases names, contact details, travelers, notes and the private link, but keeps the money', async () => {
    const email = `${unique('erase')}@example.com`;
    const sch = await newSchedule();
    const { booking, guestAccessToken } = await book(sch, email);
    await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'ACCEPTED' });
    await admin.post(`/api/admin/bookings/${booking.id}/payments`).send({ type: 'PAYMENT', amount: 500, method: 'CASH', paymentDate: new Date().toISOString().slice(0, 10) });
    await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'CANCELLED', remarks: 'Customer asked' });
    await request(app).post('/api/inquiries').send({ name: 'Maria Privacy', email, phone: '09171234567', subject: 'Question', message: 'Do you go to Coron?' });
    const inq = await prisma.inquiry.findFirst({ where: { email }, orderBy: { id: 'desc' } });
    await admin.patch(`/api/admin/inquiries/${inq.id}`).send({ response: 'Hi Maria Privacy, yes we do.' });

    const res = await admin.post('/api/admin/customers/erase').send({ email: email.toUpperCase(), confirm: true });
    expect(res.status).toBe(200);
    expect(res.body.data.reservations).toBe(1);

    const row = await prisma.booking.findUnique({ where: { id: booking.id }, include: { guests: true, payments: true } });
    expect(row).toMatchObject({ contactName: privacy.ERASED_NAME, contactEmail: privacy.ERASED_EMAIL, meetingPlace: null, specialRequests: null, guestAccessTokenHash: null });
    expect(row.personalDataErasedAt).toBeInstanceOf(Date);
    expect(row.guests.every((g) => g.fullName === privacy.ERASED_NAME)).toBe(true);
    expect(Number(row.amountPaid)).toBe(500);
    expect(row.payments).toHaveLength(1);
    expect(await prisma.inquiry.count({ where: { email } })).toBe(0);
    expect(await prisma.inquiryReply.count({ where: { inquiryId: inq.id } })).toBe(0); // replies can repeat their details

    // The private link no longer opens the reservation, and the person is gone from Customers.
    expect((await request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', guestAccessToken)).status).not.toBe(200);
    expect((await admin.get('/api/admin/customers/detail').query({ email })).status).toBe(404);
    const list = await admin.get('/api/admin/customers').query({ q: 'Erased' });
    expect(list.body.data).toHaveLength(0);

    // Nothing left to erase.
    expect((await admin.post('/api/admin/customers/erase').send({ email, confirm: true })).status).toBe(404);
    const log = await prisma.activityLog.findFirst({ where: { action: 'CUSTOMER_DATA_ERASED' }, orderBy: { id: 'desc' } });
    expect(JSON.stringify(log.details)).not.toContain(email);
  });
});

describe('Automatic erasure after the retention period', () => {
  afterAll(() => prisma.websiteSetting.deleteMany({ where: { key: 'legal' } }));

  it('erases reservations whose tour was longer ago than the retention period', async () => {
    const sch = await newSchedule();
    const old = (await book(sch, `${unique('old')}@example.com`)).booking;
    const recent = (await book(sch, `${unique('new')}@example.com`)).booking;
    const sixYearsAgo = new Date();
    sixYearsAgo.setFullYear(sixYearsAgo.getFullYear() - 6);
    await prisma.booking.update({ where: { id: old.id }, data: { travelDate: sixYearsAgo, status: 'COMPLETED' } });

    await privacy.runRetention();
    expect((await prisma.booking.findUnique({ where: { id: old.id } })).contactName).toBe(privacy.ERASED_NAME);
    expect((await prisma.booking.findUnique({ where: { id: recent.id } })).contactName).toBe('Maria Privacy');
  });

  it('uses the retention period set in Settings', async () => {
    const bad = await admin.put('/api/admin/settings/legal').send({ retentionYears: 0 });
    expect(bad.status).toBe(422);
    expect((await admin.put('/api/admin/settings/legal').send({ retentionYears: 7 })).status).toBe(200);
    expect(await privacy.retentionYears()).toBe(7);
  });
});

describe('Legal pages settings', () => {
  afterAll(() => prisma.websiteSetting.deleteMany({ where: { key: 'legal' } }));

  it('saves the policies, stamps when they changed, and shows them publicly', async () => {
    const res = await admin.put('/api/admin/settings/legal').send({ businessName: 'On-It Palawan Travel and Tours Services', registrationNo: 'DTI 1234567', privacyPolicy: '## Who we are\nWe run tours.', terms: '## Bookings\nBe on time.' });
    expect(res.status).toBe(200);
    expect(res.body.data.privacyUpdatedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.body.data.termsUpdatedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const pub = await request(app).get('/api/settings/public');
    expect(pub.body.data.legal).toMatchObject({ registrationNo: 'DTI 1234567', privacyPolicy: '## Who we are\nWe run tours.' });

    expect((await admin.put('/api/admin/settings/legal').send({ privacyEmail: 'not-an-email' })).status).toBe(422);
    expect((await admin.put('/api/admin/settings/legal').send({ terms: 'x'.repeat(20001) })).status).toBe(422);
  });
});
