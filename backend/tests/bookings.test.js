const crypto = require('crypto');
const { request, app, prisma, seededPackage, newSchedule, bookingBody, travelers, captureEmails, flush, today, addDays } = require('./helpers');

const key = () => crypto.randomUUID();
const post = (agentOrApp, body, k = key()) => agentOrApp.post('/api/bookings').set('Idempotency-Key', k).send(body);
const track = (ref, token) => request(app).get(`/api/bookings/track/${ref}`).set('X-Booking-Token', token);
const cancel = (ref, token, body = {}) => request(app).post(`/api/bookings/track/${ref}/cancel`).set('X-Booking-Token', token).send(body);

afterAll(() => prisma.$disconnect());

describe('Reservations (no account needed)', () => {
  test('creates a PENDING/UNPAID booking; total is computed on the server; seats are reserved', async () => {
    const sch = await newSchedule({ capacity: 10 });
    const res = await post(request(app), bookingBody(sch, 3, { totalAmount: '1.00', unitPrice: '0.01' }));
    expect(res.status).toBe(201);
    const { booking: b, guestAccessToken } = res.body.data;
    expect(b.referenceNo).toMatch(/^OIP-\d{6}-[A-Z2-9]{6}$/);
    expect(b).toMatchObject({ status: 'PENDING', paymentStatus: 'UNPAID', numTravelers: 3, unitPrice: '2500.00', totalAmount: '7500.00', amountPaid: '0.00', balance: '7500.00' });
    expect(b.contactEmail).toBe('juan@example.com');
    expect(b.travelers).toHaveLength(3);
    expect(b.travelers[0].isLead).toBe(true);
    expect(guestAccessToken).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(JSON.stringify(res.body)).not.toMatch(/adminNotes|guestAccessTokenHash|idempotency/i);
    expect((await prisma.tourSchedule.findUnique({ where: { id: sch.id } })).reservedSlots).toBe(3);

    const detail = await track(b.referenceNo, guestAccessToken);
    expect(detail.body.data.statusHistory[0]).toMatchObject({ toStatus: 'PENDING' });
  });

  test('a staff session on the public site does not attach the booking to the staff account', async () => {
    const { newStaffUser } = require('./helpers');
    const sch = await newSchedule();
    const { agent } = await newStaffUser();
    const res = await post(agent, bookingBody(sch, 1));
    expect(res.status).toBe(201);
    expect(res.body.data.guestAccessToken).toBeTruthy();
    const row = await prisma.booking.findUnique({ where: { referenceNo: res.body.data.booking.referenceNo } });
    expect(row.customerId).toBeNull();
  });

  test('the old customer-account endpoints are gone', async () => {
    expect((await request(app).get('/api/bookings/mine')).status).toBe(404);
    expect((await request(app).post('/api/reviews').send({ referenceNo: 'OIP-000000-AAAAAA', rating: 5 })).status).toBe(404);
  });

  test('schedule price override is used for the total', async () => {
    const sch = await newSchedule({ price: '3000.00' });
    const res = await post(request(app), bookingBody(sch, 2));
    expect(res.body.data.booking.totalAmount).toBe('6000.00');
  });

  test('every contact detail is required; all missing fields are reported', async () => {
    const sch = await newSchedule();
    const res = await post(request(app), bookingBody(sch, 1, { contact: {} }));
    expect(res.status).toBe(422);
    expect(res.body.errors.map((e) => e.field).sort()).toEqual(['contact.email', 'contact.name', 'contact.phone']);
  });

  test('cancel a PENDING booking with the private link: seats released, history recorded, cannot cancel twice', async () => {
    const sch = await newSchedule({ capacity: 5 });
    const { booking, guestAccessToken } = (await post(request(app), bookingBody(sch, 4))).body.data;
    const res = await cancel(booking.referenceNo, guestAccessToken, { reason: 'Change of plans' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');
    expect(res.body.data.statusHistory.map((h) => h.toStatus)).toEqual(['PENDING', 'CANCELLED']);
    expect((await prisma.tourSchedule.findUnique({ where: { id: sch.id } })).reservedSlots).toBe(0);
    expect((await cancel(booking.referenceNo, guestAccessToken)).status).toBe(409);
  });

  test('cancellation policy: a CONFIRMED booking inside the cutoff cannot be cancelled online', async () => {
    const pkg = await seededPackage();
    await prisma.tourPackage.update({ where: { id: pkg.id }, data: { cancellationCutoffDays: 3 } });
    try {
      const near = (await post(request(app), bookingBody(await newSchedule({ daysAhead: 2 }), 1))).body.data;
      const far = (await post(request(app), bookingBody(await newSchedule({ daysAhead: 10 }), 1))).body.data;
      await prisma.booking.updateMany({ where: { referenceNo: { in: [near.booking.referenceNo, far.booking.referenceNo] } }, data: { status: 'CONFIRMED' } });

      const blocked = await cancel(near.booking.referenceNo, near.guestAccessToken);
      expect(blocked.status).toBe(409);
      expect(blocked.body.message).toMatch(/3 day/);
      expect((await cancel(far.booking.referenceNo, far.guestAccessToken)).status).toBe(200);
    } finally {
      await prisma.tourPackage.update({ where: { id: pkg.id }, data: { cancellationCutoffDays: 1 } });
    }
  });
});

describe('Reservation tracking (reference + private link)', () => {
  test('guest gets a private token once; only its hash is stored; token is required to view', async () => {
    const sch = await newSchedule();
    const mail = captureEmails();
    try {
      const res = await post(request(app), bookingBody(sch, 2));
      expect(res.status).toBe(201);
      const { booking, guestAccessToken } = res.body.data;
      expect(guestAccessToken).toMatch(/^[A-Za-z0-9_-]{40,}$/);

      const row = await prisma.booking.findUnique({ where: { referenceNo: booking.referenceNo } });
      expect(row.customerId).toBeNull();
      expect(row.guestAccessTokenHash).not.toBe(guestAccessToken);
      expect(row.guestAccessTokenHash).toHaveLength(64);

      const view = await request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', guestAccessToken);
      expect(view.status).toBe(200);
      expect(view.body.data.referenceNo).toBe(booking.referenceNo);

      const wrong = await request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', 'x'.repeat(43));
      const missing = await request(app).get(`/api/bookings/track/OIP-000000-ZZZZZZ`).set('X-Booking-Token', guestAccessToken);
      expect(wrong.status).toBe(404);
      expect(missing.status).toBe(404);
      expect(wrong.body.message).toBe(missing.body.message);
      expect((await request(app).get(`/api/bookings/track/${booking.referenceNo}`)).status).toBe(422);

      await flush();
      const toGuest = mail.sent.find((m) => m.to === 'juan@example.com');
      expect(toGuest.html).toContain(`/bookings/track/${booking.referenceNo}?t=${guestAccessToken}`);
      expect(mail.sent.find((m) => m.to === 'agency@test.local')).toBeTruthy(); // admin alert
    } finally {
      mail.restore();
    }
  });

  test('"find my reservation": same answer either way; emails a new link; the old link stops working', async () => {
    const sch = await newSchedule();
    const first = await post(request(app), bookingBody(sch, 1, { contact: { name: 'Lookup Guest', email: 'lookup@example.com', phone: '09171112222' } }));
    const { booking, guestAccessToken: oldToken } = first.body.data;
    const mail = captureEmails();
    try {
      const good = await request(app).post('/api/bookings/track/lookup').send({ referenceNo: booking.referenceNo, email: 'LOOKUP@example.com' });
      const bad = await request(app).post('/api/bookings/track/lookup').send({ referenceNo: booking.referenceNo, email: 'someone-else@example.com' });
      expect(good.status).toBe(200);
      expect(good.body.message).toBe(bad.body.message);
      await flush();
      const sent = mail.sent.filter((m) => /reservation link/i.test(m.subject));
      expect(sent).toHaveLength(1);
      expect(sent[0].to).toBe('lookup@example.com');
      const newToken = decodeURIComponent(/\?t=([^"&]+)/.exec(sent[0].html)[1]);
      expect((await request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', newToken)).status).toBe(200);
      expect((await request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', oldToken)).status).toBe(404);
    } finally {
      mail.restore();
    }
  });

  test('guest can cancel with the token; seats released', async () => {
    const sch = await newSchedule({ capacity: 4 });
    const { booking, guestAccessToken } = (await post(request(app), bookingBody(sch, 2))).body.data;
    const res = await request(app).post(`/api/bookings/track/${booking.referenceNo}/cancel`).set('X-Booking-Token', guestAccessToken).send({ reason: 'Sick' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');
    expect((await prisma.tourSchedule.findUnique({ where: { id: sch.id } })).reservedSlots).toBe(0);
  });

  test('HTML in guest input is escaped in emails', async () => {
    const sch = await newSchedule();
    const mail = captureEmails();
    try {
      await post(request(app), bookingBody(sch, 1, { contact: { name: '<script>alert(1)</script>', email: 'xss@example.com', phone: '09170000000' }, specialRequests: '<img src=x onerror=alert(1)>' }));
      await flush();
      const html = mail.sent.map((m) => m.html).join('\n');
      expect(html).not.toContain('<script>alert(1)</script>');
      expect(html).not.toContain('<img src=x');
      expect(html).toContain('&lt;script&gt;');
    } finally {
      mail.restore();
    }
  });
});

describe('Reservations: integrity rules', () => {
  test('NO SEAT LIMIT: 12 simultaneous 1-seat requests on a 5-seat schedule all succeed and are all counted', async () => {
    // Extra travelers are passed to a partner agency by staff; customers are never refused for capacity.
    const sch = await newSchedule({ capacity: 5 });
    const results = await Promise.all(Array.from({ length: 12 }, () => post(request(app), bookingBody(sch, 1))));
    expect(results.map((r) => r.status)).toEqual(Array(12).fill(201));
    const fresh = await prisma.tourSchedule.findUnique({ where: { id: sch.id } });
    expect(fresh.reservedSlots).toBe(12); // no lost updates under concurrency
    expect(await prisma.booking.count({ where: { scheduleId: sch.id } })).toBe(12);
  });

  test('customers never see seat counts on the public calendar', async () => {
    const sch = await newSchedule({ capacity: 3 });
    await post(request(app), bookingBody(sch, 2));
    const t = (await request(app).get('/api/tours/underground-river-tour')).body.data;
    const s = t.schedules.find((x) => x.id === sch.id);
    expect(s).toBeTruthy();
    for (const k of ['maxCapacity', 'reservedSlots', 'availableSlots', 'isFull']) expect(s).not.toHaveProperty(k);
  });

  test('a closed date refuses new reservations', async () => {
    const sch = await newSchedule();
    await prisma.tourSchedule.update({ where: { id: sch.id }, data: { status: 'CLOSED' } });
    const res = await post(request(app), bookingBody(sch, 1));
    expect(res.status).toBe(409);
  });

  test('DUPLICATE SUBMISSION: same Idempotency-Key returns the same booking, seats counted once', async () => {
    const sch = await newSchedule({ capacity: 10 });
    const k = key();
    const [a, b] = await Promise.all([post(request(app), bookingBody(sch, 2), k), post(request(app), bookingBody(sch, 2), k)]);
    const c = await post(request(app), bookingBody(sch, 2), k);
    const refs = new Set([a, b, c].map((r) => r.body.data.booking.referenceNo));
    expect(refs.size).toBe(1);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(c.status).toBe(200);
    expect((await prisma.tourSchedule.findUnique({ where: { id: sch.id } })).reservedSlots).toBe(2);
  });

  test('a replayed request gets a fresh private link (old one stops working)', async () => {
    const sch = await newSchedule();
    const k = key();
    const first = (await post(request(app), bookingBody(sch, 1), k)).body.data;
    const again = (await post(request(app), bookingBody(sch, 1), k)).body.data;
    expect(again.booking.referenceNo).toBe(first.booking.referenceNo);
    expect((await track(first.booking.referenceNo, again.guestAccessToken)).status).toBe(200);
    expect((await track(first.booking.referenceNo, first.guestAccessToken)).status).toBe(404);
  });

  test('an Idempotency-Key used by someone else (different email) is refused', async () => {
    const sch = await newSchedule();
    const k = key();
    await post(request(app), bookingBody(sch, 1), k);
    const other = bookingBody(sch, 1, { contact: { name: 'Other Person', email: 'other@example.com', phone: '09170000000' } });
    expect((await post(request(app), other, k)).status).toBe(409);
  });

  test('only the lead traveler is needed: no list → lead is the contact person', async () => {
    const sch = await newSchedule();
    const body = bookingBody(sch, 4);
    delete body.travelers;
    const res = await post(request(app), body);
    expect(res.status).toBe(201);
    expect(res.body.data.booking.numTravelers).toBe(4);
    expect(res.body.data.booking.travelers).toEqual([expect.objectContaining({ fullName: 'Juan Dela Cruz', isLead: true })]);
    expect((await prisma.tourSchedule.findUnique({ where: { id: sch.id } })).reservedSlots).toBe(4);
    const lead = await post(request(app), { ...bookingBody(sch, 2), travelers: [{ fullName: 'Maria Lead' }] });
    expect(lead.body.data.booking.travelers.map((t) => t.fullName)).toEqual(['Maria Lead']);
  });

  test('missing Idempotency-Key, more traveler details than travelers, too many travelers → 422', async () => {
    const sch = await newSchedule();
    expect((await request(app).post('/api/bookings').send(bookingBody(sch, 1))).status).toBe(422);
    expect((await post(request(app), { ...bookingBody(sch, 2), travelers: travelers(3) })).status).toBe(422);
    expect((await post(request(app), bookingBody(sch, 25))).status).toBe(422);
  });

  test('closed, cancelled, past and unknown schedules cannot be booked', async () => {
    const closed = await newSchedule();
    await prisma.tourSchedule.update({ where: { id: closed.id }, data: { status: 'CLOSED' } });
    expect((await post(request(app), bookingBody(closed, 1))).status).toBe(409);

    const pkg = await seededPackage();
    const past = await prisma.tourSchedule.create({ data: { tourPackageId: pkg.id, departureDate: addDays(today(), -1), maxCapacity: 10 } });
    expect((await post(request(app), bookingBody(past, 1))).status).toBe(409);
    const sameDay = await prisma.tourSchedule.create({ data: { tourPackageId: pkg.id, departureDate: today(), maxCapacity: 10 } });
    expect((await post(request(app), bookingBody(sameDay, 1))).status).toBe(409);

    expect((await post(request(app), bookingBody({ id: 99999999 }, 1))).status).toBe(404);
  });

  test('archived tour cannot be booked even with a valid schedule id', async () => {
    const sch = await newSchedule();
    const pkg = await seededPackage();
    await prisma.tourPackage.update({ where: { id: pkg.id }, data: { status: 'ARCHIVED' } });
    try {
      expect((await post(request(app), bookingBody(sch, 1))).status).toBe(422);
    } finally {
      await prisma.tourPackage.update({ where: { id: pkg.id }, data: { status: 'ACTIVE' } });
    }
  });
});
