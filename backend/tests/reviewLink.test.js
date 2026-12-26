/** The secret review link: the admin gives it to every traveler, who reviews a tour of their choice. */
const crypto = require('crypto');
const { request, app, prisma, ADMIN, loginAs, newStaff, seededPackage, unique, newSchedule, bookingBody, captureEmails, flush, payDeposit, today } = require('./helpers');

let admin;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
});
afterAll(() => prisma.$disconnect());

const linkKey = async () => (await admin.get('/api/admin/review-link')).body.data.key;
const send = (key, body) => request(app).post(`/api/review-link/${key}/reviews`).send(body);

describe('Secret review link', () => {
  test('only an admin sees the link; staff and visitors do not', async () => {
    const res = await admin.get('/api/admin/review-link');
    expect(res.status).toBe(200);
    expect(res.body.data.key).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    // The same link every time until a new one is made.
    expect(await linkKey()).toBe(res.body.data.key);
    expect((await (await newStaff()).get('/api/admin/review-link')).status).toBe(403);
    expect((await request(app).get('/api/admin/review-link')).status).toBe(401);
    // Not in the public settings or the Settings page.
    expect(JSON.stringify((await request(app).get('/api/settings/public')).body)).not.toContain(res.body.data.key);
    expect(JSON.stringify((await admin.get('/api/admin/settings')).body)).not.toContain(res.body.data.key);
  });

  test('anyone with the link can review any tour; it waits for approval', async () => {
    const key = await linkKey();
    const pkg = await seededPackage();
    const list = await request(app).get(`/api/review-link/${key}`);
    expect(list.status).toBe(200);
    expect(list.body.data.mode).toBe('GENERAL');
    expect(list.body.data.tours).toEqual(expect.arrayContaining([expect.objectContaining({ id: pkg.id, title: pkg.title, kind: 'TOUR' })]));

    const name = unique('Maria ');
    const res = await send(key, { tourPackageId: pkg.id, rating: 5, reviewerName: name, title: 'Amazing', comment: 'Loved the river.' });
    expect(res.status).toBe(201);
    // A second traveler of the same group can review too.
    expect((await send(key, { tourPackageId: pkg.id, rating: 4, reviewerName: unique('Jose ') })).status).toBe(201);

    const saved = await prisma.review.findFirst({ where: { reviewerName: name } });
    expect(saved).toMatchObject({ status: 'PENDING', viaLink: true, bookingId: null, tourPackageId: pkg.id, rating: 5 });
    // Not on the tour page until approved.
    const page = await request(app).get(`/api/tours/${pkg.slug}`);
    expect(JSON.stringify(page.body)).not.toContain(name);

    // The admin sees it as "from the review link"; it cannot be edited, only moderated or deleted.
    const listed = await admin.get('/api/admin/reviews?source=LINK');
    expect(listed.body.data.find((r) => r.id === saved.id)).toMatchObject({ source: 'LINK', status: 'PENDING' });
    expect((await admin.get('/api/admin/reviews?source=ADMIN')).body.data.some((r) => r.id === saved.id)).toBe(false);
    await admin.patch(`/api/admin/reviews/${saved.id}`).send({ comment: 'Changed by staff', status: 'APPROVED' });
    expect(await prisma.review.findUnique({ where: { id: saved.id } })).toMatchObject({ comment: 'Loved the river.', status: 'APPROVED' });
    expect((await admin.delete(`/api/admin/reviews/${saved.id}`)).status).toBe(200);
  });

  test('checks the fields', async () => {
    const key = await linkKey();
    const pkg = await seededPackage();
    expect((await send(key, { tourPackageId: pkg.id, rating: 5 })).status).toBe(422); // no name
    expect((await send(key, { tourPackageId: pkg.id, rating: 9, reviewerName: 'A' })).status).toBe(422);
    expect((await send(key, { rating: 5, reviewerName: 'A' })).status).toBe(422); // no tour
    expect((await send(key, { tourPackageId: 99999999, rating: 5, reviewerName: 'A' })).status).toBe(422);
    expect((await send(key, { tourPackageId: pkg.id, rating: 5, reviewerName: 'A', website: 'spam' })).status).toBe(422);
  });

  test('a wrong link, or the old one after making a new link, does not work', async () => {
    const pkg = await seededPackage();
    const old = await linkKey();
    expect((await request(app).get('/api/review-link/not-the-right-key-123')).status).toBe(404);
    expect((await send('not-the-right-key-123', { tourPackageId: pkg.id, rating: 5, reviewerName: 'A' })).status).toBe(404);

    expect((await (await newStaff()).post('/api/admin/review-link/renew')).status).toBe(403);
    const renewed = await admin.post('/api/admin/review-link/renew');
    expect(renewed.status).toBe(200);
    const fresh = renewed.body.data.key;
    expect(fresh).not.toBe(old);
    expect((await request(app).get(`/api/review-link/${old}`)).status).toBe(404);
    expect((await send(old, { tourPackageId: pkg.id, rating: 5, reviewerName: 'A' })).status).toBe(404);
    expect((await request(app).get(`/api/review-link/${fresh}`)).status).toBe(200);
  });

  test("a reservation's group link: the lead gets it when the tour is completed; one review per traveler", async () => {
    const mail = captureEmails();
    try {
      const email = `${unique('lead')}@e2e.example.com`;
      const sch = await newSchedule({ daysAhead: 12 });
      const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 2, { contact: { name: 'Ana Lead', email, phone: '09171234567' } }));
      const { booking, guestAccessToken } = res.body.data;
      await payDeposit(booking.id);
      await prisma.booking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED', travelDate: today() } });
      await flush();
      mail.sent.length = 0;

      expect((await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'COMPLETED' })).status).toBe(200);
      await flush();
      const msg = mail.sent.find((m) => m.to === email);
      expect(msg.html).toContain('Leave a review');
      expect(msg.html).toContain('share this link with everyone who joined');
      const key = msg.html.match(/https?:\/\/[^"]*\/review\/([\w-]+)/)[1];
      // The reservation page shows the same link and how many reviewed.
      const page = await request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', guestAccessToken);
      expect(page.body.data).toMatchObject({ reviewKey: key, reviewCount: 0, hasReview: false });

      // The lead reviews on the reservation page, a second traveler from the shared link.
      expect((await request(app).post(`/api/bookings/track/${booking.referenceNo}/review`).set('X-Booking-Token', guestAccessToken).send({ rating: 5 })).status).toBe(201);
      expect((await request(app).get(`/api/review-link/${key}`)).body.data).toMatchObject({ mode: 'BOOKING', travelers: 2, reviewed: 1 });
      expect((await send(key, { rating: 4, reviewerName: 'Ben Traveler' })).status).toBe(201);
      expect((await send(key, { rating: 3, reviewerName: 'Extra' })).status).toBe(409);
      expect(await prisma.review.count({ where: { bookingId: booking.id } })).toBe(2);
      const listed = await admin.get('/api/admin/reviews?source=BOOKING');
      expect(listed.body.data.filter((r) => r.bookingId === booking.id)).toHaveLength(2);

      // After the reservation's details are erased, the link stops working.
      await prisma.booking.update({ where: { id: booking.id }, data: { personalDataErasedAt: new Date() } });
      expect((await request(app).get(`/api/review-link/${key}`)).status).toBe(404);
    } finally {
      mail.restore();
    }
  });

  test('a reservation that is not completed has no group link', async () => {
    const sch = await newSchedule({ daysAhead: 13 });
    const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 2));
    const { booking, guestAccessToken } = res.body.data;
    const page = await request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', guestAccessToken);
    expect(page.body.data.reviewKey).toBeNull();
    // Even a key set on it by mistake opens nothing until the tour is completed.
    await prisma.booking.update({ where: { id: booking.id }, data: { reviewKey: `k${crypto.randomUUID().replace(/-/g, '')}` } });
    const key = (await prisma.booking.findUnique({ where: { id: booking.id } })).reviewKey;
    expect((await request(app).get(`/api/review-link/${key}`)).status).toBe(404);
  });
});
