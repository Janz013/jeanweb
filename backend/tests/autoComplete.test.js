/** Confirmed reservations are marked completed by themselves the day after the tour ends. */
const crypto = require('crypto');
const { request, app, prisma, ADMIN, loginAs, newSchedule, bookingBody, captureEmails, flush, today, addDays, seededPackage, unique } = require('./helpers');
const autoComplete = require('../src/services/autoCompleteService');

let admin;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
});
afterAll(() => prisma.$disconnect());

const book = async (schedule, email) => {
  const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(schedule, 2, { contact: { name: 'Ana Cruz', email, phone: '09171234567' } }));
  expect(res.status).toBe(201);
  return res.body.data.booking;
};
/** Test set-up: a confirmed reservation whose tour started `daysAgo` days ago. */
const confirmedOn = (id, daysAgo, status = 'CONFIRMED') => prisma.booking.update({ where: { id }, data: { status, travelDate: addDays(today(), -daysAgo) } });
const statusOf = async (id) => (await prisma.booking.findUnique({ where: { id } })).status;

describe('Auto-complete after the tour', () => {
  test('completes confirmed tours from the day after, sends the review email, leaves the rest', async () => {
    const mail = captureEmails();
    try {
      const s = await newSchedule({ daysAhead: 20 });
      const yesterday = await book(s, `${unique('y')}@example.com`);
      const todayTour = await book(s, `${unique('t')}@example.com`);
      const unpaid = await book(s, `${unique('u')}@example.com`);
      await confirmedOn(yesterday.id, 1);
      await confirmedOn(todayTour.id, 0);
      await confirmedOn(unpaid.id, 3, 'PENDING'); // deposit never paid: staff decide
      await flush();
      mail.sent.length = 0; // only the emails from here on

      const r = await autoComplete.runOnce();
      expect(r.completed).toBeGreaterThanOrEqual(1);
      expect(await statusOf(yesterday.id)).toBe('COMPLETED');
      expect(await statusOf(todayTour.id)).toBe('CONFIRMED'); // the tour is today: not yet
      expect(await statusOf(unpaid.id)).toBe('PENDING');

      const done = await prisma.booking.findUnique({ where: { id: yesterday.id }, include: { statusHistory: { orderBy: { id: 'desc' }, take: 1 } } });
      expect(done.completedAt).not.toBeNull();
      expect(done.statusHistory[0]).toMatchObject({ fromStatus: 'CONFIRMED', toStatus: 'COMPLETED', changedById: null, remarks: autoComplete.REMARKS });

      await flush();
      const sent = mail.sent.filter((m) => m.to === yesterday.contactEmail);
      expect(sent).toHaveLength(1);
      expect(sent[0].html).toMatch(/Leave a review/);
      expect(mail.sent.some((m) => m.to === todayTour.contactEmail || m.to === unpaid.contactEmail)).toBe(false);

      // Running again does nothing more.
      await autoComplete.runOnce();
      await flush();
      expect(mail.sent.filter((m) => m.to === yesterday.contactEmail)).toHaveLength(1);
    } finally {
      mail.restore();
    }
  });

  test('a tour of several days waits until the day after its last day', async () => {
    const pkg = await seededPackage();
    const created = await admin.post('/api/admin/tours').send({ title: unique('Three day tour '), destinationId: pkg.destinationId, categoryId: pkg.categoryId, price: '9000', durationDays: 3 });
    expect(created.status).toBe(201);
    const s = await newSchedule({ daysAhead: 20, packageId: created.body.data.id });
    const b = await book(s, `${unique('m')}@example.com`);

    await confirmedOn(b.id, 2); // started 2 days ago: today is its last day
    await autoComplete.runOnce();
    expect(await statusOf(b.id)).toBe('CONFIRMED');

    await confirmedOn(b.id, 3); // its last day was yesterday
    await autoComplete.runOnce();
    expect(await statusOf(b.id)).toBe('COMPLETED');
  });

  test('a cart reservation gets one email for its completed tours', async () => {
    const mail = captureEmails();
    try {
      const email = `${unique('c')}@example.com`;
      const a = await newSchedule({ daysAhead: 21 });
      const c = await newSchedule({ daysAhead: 22 });
      const res = await request(app).post('/api/bookings/trips').set('Idempotency-Key', crypto.randomUUID())
        .send({ contact: { name: 'Lito Ramos', email, phone: '09172223333' }, acceptTerms: true, items: [{ scheduleId: a.id, numTravelers: 2 }, { scheduleId: c.id, numTravelers: 1 }] });
      expect(res.status).toBe(201);
      const [first, second] = res.body.data.trip.bookings;
      await confirmedOn(first.id, 2);
      await confirmedOn(second.id, 1);
      await flush();
      mail.sent.length = 0;

      await autoComplete.runOnce();
      expect(await statusOf(first.id)).toBe('COMPLETED');
      expect(await statusOf(second.id)).toBe('COMPLETED');
      await flush();
      const sent = mail.sent.filter((m) => m.to === email);
      expect(sent).toHaveLength(1);
      expect(sent[0].subject).toContain(res.body.data.trip.referenceNo);
    } finally {
      mail.restore();
    }
  });
});
