const crypto = require('crypto');
const { request, app, prisma, ADMIN, loginAs, createUser, newStaff, seededPackage, newSchedule, bookingBody, captureEmails, flush, today, addDays, ymdOf, unique, payDeposit } = require('./helpers');

let admin;
let staff;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
  staff = await newStaff();
});
afterAll(() => prisma.$disconnect());

const book = async (sch, n = 2, agent = request(app), extra = {}) => {
  const res = await agent.post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, n, extra));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data;
};

describe('Access control (RBAC)', () => {
  test('anonymous → 401 on every admin area, including with a leftover customer session', async () => {
    const jwt = require('jsonwebtoken');
    const env = require('../src/config/env');
    const { user } = await createUser('CUSTOMER');
    const cookie = `tt_session=${jwt.sign({ sub: String(user.id), tv: user.tokenVersion }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' })}`;
    for (const path of ['/api/admin/stats', '/api/admin/bookings', '/api/admin/payments', '/api/admin/customers', '/api/admin/tours', '/api/admin/settings', '/api/admin/reports/bookings']) {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).get(path).set('Cookie', cookie)).status).toBe(401);
    }
  });

  test('staff can manage reservations but NOT settings, reports, staff, activity log', async () => {
    expect((await staff.get('/api/admin/bookings')).status).toBe(200);
    expect((await staff.get('/api/admin/stats')).status).toBe(200);
    expect((await staff.get('/api/admin/settings')).status).toBe(403);
    expect((await staff.get('/api/admin/reports/revenue')).status).toBe(403);
    expect((await staff.get('/api/admin/activity-logs')).status).toBe(403);
    expect((await staff.post('/api/admin/staff').send({})).status).toBe(403);
  });
});

describe('Catalogue management', () => {
  test('create destination → category → tour with lists; it appears on the public site; slug is unique', async () => {
    const d = await admin.post('/api/admin/destinations').send({ name: 'El Nido', region: 'MIMAROPA', city: 'El Nido, Palawan', shortDescription: 'Lagoons', isFeatured: true });
    expect(d.status).toBe(201);
    expect(d.body.data.slug).toBe('el-nido');
    const cat = await admin.post('/api/admin/categories').send({ name: `Island Hopping ${unique()}` });
    const t = await admin.post('/api/admin/tours').send({
      title: 'El Nido Tour A', destinationId: d.body.data.id, categoryId: cat.body.data.id, price: '1450.5', durationDays: 1,
      inclusions: ['Boat', 'Lunch'], exclusions: ['Eco fee'], itinerary: [{ title: 'Big Lagoon' }], travelRequirements: 'Valid ID',
    });
    expect(t.status).toBe(201);
    expect(t.body.data).toMatchObject({ slug: 'el-nido-tour-a', price: '1450.50', inclusions: ['Boat', 'Lunch'], exclusions: ['Eco fee'] });
    expect(t.body.data.itinerary[0]).toMatchObject({ dayNumber: 1, title: 'Big Lagoon', time: null });
    // Day tours: each stop can have a time of day, shown on the tour page.
    const timed = await admin.patch(`/api/admin/tours/${t.body.data.id}`).send({ itinerary: [{ dayNumber: 1, time: '07:30', title: 'Hotel pick-up' }, { dayNumber: 2, time: '09:00', title: 'Big Lagoon' }] });
    expect(timed.status).toBe(200);
    expect(timed.body.data.itinerary).toMatchObject([{ dayNumber: 1, time: '07:30', title: 'Hotel pick-up' }, { dayNumber: 2, time: '09:00', title: 'Big Lagoon' }]);
    expect((await admin.patch(`/api/admin/tours/${t.body.data.id}`).send({ itinerary: [{ time: '7:30am', title: 'Pick-up' }] })).status).toBe(422);
    expect((await admin.patch(`/api/admin/tours/${t.body.data.id}`).send({ itinerary: [{ time: '25:00', title: 'Pick-up' }] })).status).toBe(422);

    const dup = await admin.post('/api/admin/tours').send({ title: 'El Nido Tour A', destinationId: d.body.data.id, categoryId: cat.body.data.id, price: '1000', durationDays: 1 });
    expect(dup.body.data.slug).toBe('el-nido-tour-a-2');

    const pub = await request(app).get('/api/tours/el-nido-tour-a');
    expect(pub.status).toBe(200);

    const upd = await admin.patch(`/api/admin/tours/${t.body.data.id}`).send({ price: '1600', inclusions: ['Boat'] });
    expect(upd.body.data).toMatchObject({ price: '1600.00', inclusions: ['Boat'] });
    const log = await prisma.activityLog.findFirst({ where: { action: 'TOUR_UPDATED', entityId: t.body.data.id }, orderBy: { id: 'desc' } });
    expect(log.details).toMatchObject({ price: '1600.00', previousPrice: '1450.50' });
  });

  test('validation: bad price, missing destination, min > max travelers', async () => {
    const pkg = await seededPackage();
    expect((await admin.post('/api/admin/tours').send({ title: 'X', destinationId: pkg.destinationId, categoryId: pkg.categoryId, price: '-5', durationDays: 1 })).status).toBe(422);
    expect((await admin.post('/api/admin/tours').send({ title: 'X', destinationId: 999999, categoryId: pkg.categoryId, price: '5', durationDays: 1 })).status).toBe(422);
    expect((await admin.post('/api/admin/tours').send({ title: 'X', destinationId: pkg.destinationId, categoryId: pkg.categoryId, price: '5', durationDays: 1, minTravelers: 5, maxTravelersPerBooking: 2 })).status).toBe(422);
  });

  test('a tour with reservations cannot be deleted (archive instead); an unbooked one can', async () => {
    const pkg = await seededPackage();
    await book(await newSchedule(), 1); // make sure it has a reservation
    expect((await admin.delete(`/api/admin/tours/${pkg.id}`)).status).toBe(409);
    expect(await prisma.tourPackage.findUnique({ where: { id: pkg.id } })).not.toBeNull();
    const t = await admin.post('/api/admin/tours').send({ title: `Temp ${unique()}`, destinationId: pkg.destinationId, categoryId: pkg.categoryId, price: '100', durationDays: 1 });
    await admin.post('/api/admin/schedules').send({ tourPackageId: t.body.data.id, departureDate: ymdOf(addDays(today(), 5)), maxCapacity: 5 });
    expect((await admin.delete(`/api/admin/tours/${t.body.data.id}`)).status).toBe(200);
    const d = await prisma.destination.findUnique({ where: { slug: 'puerto-princesa' } });
    expect((await admin.delete(`/api/admin/destinations/${d.id}`)).status).toBe(409);
  });

  test('image uploads reject non-images (by content, not just extension)', async () => {
    const pkg = await seededPackage();
    const fake = await admin.post(`/api/admin/tours/${pkg.id}/images`).attach('images', Buffer.from('<?php echo 1; ?>'), { filename: 'evil.jpg', contentType: 'image/jpeg' });
    expect(fake.status).toBe(400);
    const pdf = await admin.post(`/api/admin/tours/${pkg.id}/images`).attach('images', Buffer.from('%PDF-1.4'), { filename: 'doc.pdf', contentType: 'application/pdf' });
    expect(pdf.status).toBe(400);
  });
});

describe('Schedules', () => {
  test('create single + bulk (weekdays, skips existing)', async () => {
    const t = await admin.post('/api/admin/tours').send({ title: `Sched ${unique()}`, destinationId: (await seededPackage()).destinationId, categoryId: (await seededPackage()).categoryId, price: '500', durationDays: 2 });
    const start = addDays(today(), 3);
    const single = await admin.post('/api/admin/schedules').send({ tourPackageId: t.body.data.id, departureDate: ymdOf(start), departureTime: '06:30' });
    expect(single.status).toBe(201);
    expect(single.body.data).toMatchObject({ reservedSlots: 0, departureTime: '06:30', returnDate: ymdOf(addDays(start, 1)) });
    // No seat counts: staff only see how many travelers are booked.
    for (const k of ['maxCapacity', 'availableSlots', 'isFull', 'overCapacityBy']) expect(single.body.data).not.toHaveProperty(k);
    const bulk = await admin.post('/api/admin/schedules/bulk').send({ tourPackageId: t.body.data.id, startDate: ymdOf(start), endDate: ymdOf(addDays(start, 13)), departureTime: '06:30', maxCapacity: 12 });
    expect(bulk.body.data).toEqual({ created: 13, skipped: 1 });
    // Unticked weekdays are not "skipped": only dates that already had this departure are.
    const weekly = await admin.post('/api/admin/schedules/bulk').send({ tourPackageId: t.body.data.id, startDate: ymdOf(addDays(start, 14)), endDate: ymdOf(addDays(start, 20)), weekdays: [addDays(start, 14).getUTCDay()], departureTime: '06:30', maxCapacity: 12 });
    expect(weekly.body.data).toEqual({ created: 1, skipped: 0 });
    expect((await admin.post('/api/admin/schedules').send({ tourPackageId: t.body.data.id, departureDate: ymdOf(today()), maxCapacity: 5 })).status).toBe(422);
    expect((await admin.post('/api/admin/schedules').send({ tourPackageId: t.body.data.id, departureDate: ymdOf(start), departureTime: '25:00', maxCapacity: 5 })).status).toBe(422);
  });

  test('there is no seat limit: any number of travelers can book; a booked date cannot move', async () => {
    const sch = await newSchedule({ capacity: 2 });
    await book(sch, 4);
    const res = await admin.get(`/api/admin/schedules/${sch.id}`);
    expect(res.body.data).toMatchObject({ reservedSlots: 4 });
    expect((await admin.patch(`/api/admin/schedules/${sch.id}`).send({ departureDate: ymdOf(addDays(today(), 20)) })).status).toBe(409);
  });

  test('closing a schedule stops new bookings; reopening allows them', async () => {
    const sch = await newSchedule();
    await admin.patch(`/api/admin/schedules/${sch.id}`).send({ status: 'CLOSED' });
    const blocked = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 1));
    expect(blocked.status).toBe(409);
    await admin.patch(`/api/admin/schedules/${sch.id}`).send({ status: 'OPEN' });
    await book(sch, 1);
  });

  test('cancelling a schedule cancels its active reservations, releases seats and emails customers', async () => {
    const sch = await newSchedule({ capacity: 10 });
    const a = await book(sch, 2);
    const b = await book(sch, 3);
    const mail = captureEmails();
    try {
      const res = await admin.post(`/api/admin/schedules/${sch.id}/cancel`).send({ reason: 'Typhoon signal no. 2' });
      expect(res.status).toBe(200);
      expect(res.body.data.cancelledBookings.sort()).toEqual([a.booking.referenceNo, b.booking.referenceNo].sort());
      expect(res.body.data.schedule).toMatchObject({ status: 'CANCELLED', reservedSlots: 0 });
      await flush();
      expect(mail.sent.filter((m) => /cancelled/i.test(m.subject))).toHaveLength(2);
      expect(mail.sent.filter((m) => /cancelled/i.test(m.subject)).every((m) => m.html.includes('Typhoon'))).toBe(true);
    } finally {
      mail.restore();
    }
  });

  test('schedules with bookings cannot be deleted', async () => {
    const sch = await newSchedule();
    await book(sch, 1);
    expect((await admin.delete(`/api/admin/schedules/${sch.id}`)).status).toBe(409);
  });
});

describe('Reservation management', () => {
  test('50% deposit: accept asks for it, confirming waits for it, the rest is paid in person', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 2, request(app), { contact: { name: 'Ana Cruz', email: 'ana.deposit@example.com', phone: '09171234567' } });
    const total = Number(booking.totalAmount);
    expect(booking.depositAmount).toBe((total / 2).toFixed(2));
    const mail = captureEmails();
    try {
      // Not before the deposit.
      const early = await staff.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'CONFIRMED' });
      expect(early.status).toBe(409);
      expect(early.body.message).toMatch(/50% deposit/);

      const acc = await staff.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'ACCEPTED' });
      expect(acc.status).toBe(200);
      expect(acc.body.data).toMatchObject({ status: 'PENDING', acceptedAt: expect.any(String), depositDue: (total / 2).toFixed(2) });
      expect((await staff.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'ACCEPTED' })).status).toBe(409);
      await flush();
      const accepted = mail.sent.find((m) => m.to === 'ana.deposit@example.com' && /accepted/i.test(m.subject));
      expect(accepted).toBeTruthy();
      expect(accepted.html).toMatch(/50% deposit/);
      expect(accepted.html).toMatch(/in person on the tour day/);

      // Half of the deposit is not enough.
      const pay = (amount) => staff.post(`/api/admin/bookings/${booking.id}/payments`).send({ type: 'PAYMENT', amount, method: 'GCASH', paymentDate: ymdOf(today()) });
      expect((await pay(total / 4)).status).toBe(201);
      expect((await staff.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'CONFIRMED' })).status).toBe(409);
      expect((await pay(total / 4)).status).toBe(201);
      const ok = await staff.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'CONFIRMED' });
      expect(ok.status).toBe(200);
      expect(ok.body.data).toMatchObject({ status: 'CONFIRMED', depositDue: '0.00', balance: (total / 2).toFixed(2) });
      await flush();
      const confirmed = mail.sent.find((m) => m.to === 'ana.deposit@example.com' && /confirmed/i.test(m.subject));
      expect(confirmed.html).toMatch(/paid in person on the tour day/);
      expect(confirmed.html).not.toMatch(/Pay with Wise/);
    } finally {
      mail.restore();
    }
  });

  test('confirm → customer emailed; history shows who did it', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 2, request(app), { contact: { name: 'Maria Santos', email: 'maria.confirm@example.com', phone: '09171234567' } });
    await payDeposit(booking.id);
    const mail = captureEmails();
    try {
      const res = await staff.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'CONFIRMED', remarks: 'See you at 7AM' });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CONFIRMED');
      expect(res.body.data.statusHistory.at(-1)).toMatchObject({ fromStatus: 'PENDING', toStatus: 'CONFIRMED', changedBy: expect.objectContaining({ name: 'Staff Member' }) });
      await flush();
      expect(mail.sent.find((m) => m.to === 'maria.confirm@example.com' && /confirmed/i.test(m.subject))).toBeTruthy();
    } finally {
      mail.restore();
    }
  });

  test('reject needs a reason and releases seats; invalid transitions are refused', async () => {
    const sch = await newSchedule({ capacity: 5 });
    const { booking } = await book(sch, 3);
    expect((await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'REJECTED' })).status).toBe(422);
    expect((await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'REJECTED', remarks: 'Boat unavailable' })).status).toBe(200);
    expect((await prisma.tourSchedule.findUnique({ where: { id: sch.id } })).reservedSlots).toBe(0);
    expect((await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'CONFIRMED' })).status).toBe(409);
    expect((await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'PENDING' })).status).toBe(422);
  });

  test('COMPLETED only on/after the travel date', async () => {
    const sch = await newSchedule({ daysAhead: 5 });
    const { booking } = await book(sch, 1);
    await payDeposit(booking.id);
    await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'CONFIRMED' });
    expect((await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'COMPLETED' })).status).toBe(409);
    await prisma.booking.update({ where: { id: booking.id }, data: { travelDate: addDays(today(), -1) } });
    expect((await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'COMPLETED' })).status).toBe(200);
  });

  test('two staff acting at the same moment: only one status change wins', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1);
    await payDeposit(booking.id);
    const [a, b] = await Promise.all([
      admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'CONFIRMED' }),
      staff.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'REJECTED', remarks: 'dup' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await prisma.bookingStatusHistory.count({ where: { bookingId: booking.id } })).toBe(2);
  });

  test('search/filter: by reference, status, guest type, travel date; notes are internal only', async () => {
    const sch = await newSchedule({ daysAhead: 33 });
    const { booking, guestAccessToken } = await book(sch, 1, request(app), { contact: { name: 'Filter Guest', email: 'filter@example.com', phone: '09170000000' } });
    const byRef = await staff.get('/api/admin/bookings').query({ q: booking.referenceNo });
    expect(byRef.body.data).toHaveLength(1);
    const filtered = await staff.get('/api/admin/bookings').query({ type: 'guest', status: 'PENDING', travelFrom: ymdOf(sch.departureDate), travelTo: ymdOf(sch.departureDate), tourPackageId: sch.tourPackageId });
    expect(filtered.body.data.map((b) => b.referenceNo)).toContain(booking.referenceNo);
    expect(filtered.body.meta.statusCounts.PENDING).toBeGreaterThan(0);

    await staff.patch(`/api/admin/bookings/${booking.id}/notes`).send({ adminNotes: 'VIP, needs wheelchair' });
    expect((await staff.get(`/api/admin/bookings/${booking.id}`)).body.data.adminNotes).toBe('VIP, needs wheelchair');
    const guestView = await request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', guestAccessToken);
    expect(JSON.stringify(guestView.body)).not.toContain('wheelchair');
    // Sending null clears the field (it used to be silently ignored).
    await staff.patch(`/api/admin/bookings/${booking.id}/notes`).send({ adminNotes: null });
    expect((await staff.get(`/api/admin/bookings/${booking.id}`)).body.data.adminNotes).toBeNull();
  });

  test('printable reservation slip is a PDF', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 2);
    const res = await staff.get(`/api/admin/bookings/${booking.id}/print`).buffer(true).parse((r, cb) => {
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.body.subarray(0, 4).toString()).toBe('%PDF');
    const raw = res.body.toString('latin1');
    // One page: the footer must not spill onto a second, blank page.
    expect(raw.match(/\/Type \/Page\b(?!s)/g)).toHaveLength(1);
    expect(raw).toContain('/Subtype /Image'); // the logo
  });
});

describe('Manual payments', () => {
  const pay = (agent, id, body) => agent.post(`/api/admin/bookings/${id}/payments`).send({ method: 'GCASH', paymentDate: ymdOf(today()), ...body });

  test('partial → paid; status and balance recomputed; the guest sees it but cannot write', async () => {
    const sch = await newSchedule();
    const { booking, guestAccessToken } = await book(sch, 2); // 5000.00
    const p1 = await pay(staff, booking.id, { amount: '2000', transactionReference: 'GC-111' });
    expect(p1.status).toBe(201);
    expect(p1.body.data.booking).toMatchObject({ amountPaid: '2000.00', paymentStatus: 'PARTIALLY_PAID' });
    const p2 = await pay(staff, booking.id, { amount: '3000', method: 'CASH' });
    expect(p2.body.data.booking).toMatchObject({ amountPaid: '5000.00', paymentStatus: 'PAID' });

    const mine = await request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', guestAccessToken);
    expect(mine.body.data).toMatchObject({ paymentStatus: 'PAID', amountPaid: '5000.00', balance: '0.00' });
    expect(mine.body.data.payments).toHaveLength(2);
    expect(JSON.stringify(mine.body.data.payments)).not.toMatch(/recordedBy|notes/);
    // Nothing public can create payments.
    expect((await request(app).post(`/api/admin/bookings/${booking.id}/payments`).send({ amount: '1', method: 'CASH', paymentDate: ymdOf(today()) })).status).toBe(401);
    expect((await request(app).post(`/api/bookings/track/${booking.referenceNo}/payments`).set('X-Booking-Token', guestAccessToken).send({ amount: '1' })).status).toBe(404);
  });

  test('overpayment, future date, zero amount, payment on rejected booking → refused', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1); // 2500.00
    expect((await pay(staff, booking.id, { amount: '2500.01' })).status).toBe(422);
    expect((await pay(staff, booking.id, { amount: '100', paymentDate: ymdOf(addDays(today(), 1)) })).status).toBe(422);
    expect((await pay(staff, booking.id, { amount: '0' })).status).toBe(422);
    expect((await pay(staff, booking.id, { amount: '10.999' })).status).toBe(422);
    await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'REJECTED', remarks: 'x' });
    expect((await pay(staff, booking.id, { amount: '100' })).status).toBe(409);
  });

  test('refund → REFUNDED; refund larger than received is refused', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1);
    await pay(staff, booking.id, { amount: '1000' });
    expect((await pay(staff, booking.id, { type: 'REFUND', amount: '1500', method: 'CASH' })).status).toBe(422);
    const r = await pay(staff, booking.id, { type: 'REFUND', amount: '1000', method: 'CASH', notes: 'Weather cancellation' });
    expect(r.body.data.booking).toMatchObject({ amountPaid: '0.00', paymentStatus: 'REFUNDED' });
  });

  test('void: ADMIN only, needs reason, keeps the record, excluded from totals', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1);
    const p = (await pay(staff, booking.id, { amount: '2500' })).body.data.payment;
    expect((await staff.post(`/api/admin/payments/${p.id}/void`).send({ reason: 'typo' })).status).toBe(403);
    expect((await admin.post(`/api/admin/payments/${p.id}/void`).send({})).status).toBe(422);
    const v = await admin.post(`/api/admin/payments/${p.id}/void`).send({ reason: 'Recorded on wrong booking' });
    expect(v.body.data.booking).toMatchObject({ amountPaid: '0.00', paymentStatus: 'UNPAID' });
    expect(v.body.data.payment).toMatchObject({ isVoided: true, voidReason: 'Recorded on wrong booking' });
    expect(await prisma.manualPayment.count({ where: { id: p.id } })).toBe(1);
    expect((await admin.patch(`/api/admin/payments/${p.id}`).send({ amount: '1' })).status).toBe(409);
    expect(await prisma.activityLog.count({ where: { action: 'PAYMENT_VOIDED', entityId: p.id } })).toBe(1);
  });

  test('voiding a payment that would leave refunds > payments is refused', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1);
    const p = (await pay(staff, booking.id, { amount: '1000' })).body.data.payment;
    await pay(staff, booking.id, { type: 'REFUND', amount: '500', method: 'CASH' });
    expect((await admin.post(`/api/admin/payments/${p.id}/void`).send({ reason: 'x' })).status).toBe(409);
  });

  test('clearing a payment\'s reference and notes with null; blank destination country → default', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1);
    const p = (await pay(staff, booking.id, { amount: '100', transactionReference: 'GC-1', notes: 'n' })).body.data.payment;
    const e = await staff.patch(`/api/admin/payments/${p.id}`).send({ transactionReference: null, notes: null });
    expect(e.status).toBe(200);
    expect(e.body.data.payment).toMatchObject({ transactionReference: null, notes: null, amount: '100.00' });
    const d = await admin.post('/api/admin/destinations').send({ name: `Null Country ${unique()}`, country: null });
    expect(d.status).toBe(201);
    expect(d.body.data.country).toBe('Philippines');
    const u = await admin.patch(`/api/admin/destinations/${d.body.data.id}`).send({ country: null, region: null });
    expect(u.body.data.country).toBe('Philippines');
    await prisma.destination.delete({ where: { id: d.body.data.id } });
  });

  test('lowering a payment below what was already refunded is refused', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1);
    const p = (await pay(staff, booking.id, { amount: '2000' })).body.data.payment;
    await pay(staff, booking.id, { type: 'REFUND', amount: '1500', method: 'CASH' });
    const res = await staff.patch(`/api/admin/payments/${p.id}`).send({ amount: '500' });
    expect(res.status).toBe(422);
    expect(res.body.errors).toEqual([{ field: 'amount', message: 'Lower than the amount already refunded' }]);
    expect((await staff.patch(`/api/admin/payments/${p.id}`).send({ amount: '1500' })).status).toBe(200); // exactly the refund is fine
  });

  test('edit a payment: recomputed, audited with before/after', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1);
    const p = (await pay(staff, booking.id, { amount: '1000' })).body.data.payment;
    const e = await staff.patch(`/api/admin/payments/${p.id}`).send({ amount: '2500', transactionReference: 'GC-FIXED' });
    expect(e.body.data.booking.paymentStatus).toBe('PAID');
    expect(e.body.data.payment.updatedBy.name).toBe('Staff Member');
    const log = await prisma.activityLog.findFirst({ where: { action: 'PAYMENT_UPDATED', entityId: p.id } });
    expect(log.details.before.amount).toBe('1000.00');
  });

  test('CONCURRENT payments cannot overshoot the total (row lock)', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1); // 2500
    const results = await Promise.all(Array.from({ length: 5 }, () => pay(staff, booking.id, { amount: '1000' })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    const b = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(b.amountPaid.toFixed(2)).toBe('2000.00');
  });

  test('list with totals + outstanding balances', async () => {
    const list = await staff.get('/api/admin/payments').query({ from: ymdOf(today()), to: ymdOf(today()) });
    expect(list.status).toBe(200);
    expect(list.body.meta.totals).toHaveProperty('net');
    const out = await staff.get('/api/admin/payments/outstanding');
    expect(out.body.data.every((b) => Number(b.balance) > 0)).toBe(true);
  });
});

describe('Customers & staff', () => {
  test('customers = people who booked, grouped by email (latest name/phone), with their history', async () => {
    const email = `${unique('cust')}@example.com`;
    await book(await newSchedule(), 1, request(app), { contact: { name: 'Rosa Old Name', email, phone: '09170000001' } });
    await book(await newSchedule(), 2, request(app), { contact: { name: 'Rosa Reyes', email, phone: '09175550000' } });
    const list = await staff.get('/api/admin/customers').query({ q: email });
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ email, name: 'Rosa Reyes', phone: '09175550000', bookingCount: 2 });
    const detail = await staff.get('/api/admin/customers/detail').query({ email: email.toUpperCase() });
    expect(detail.status).toBe(200);
    expect(detail.body.data).toMatchObject({ email, bookingCount: 2 });
    expect(detail.body.data.bookings).toHaveLength(2);
    expect((await staff.get('/api/admin/customers/detail').query({ email: 'nobody@example.com' })).status).toBe(404);
    expect((await staff.get('/api/admin/customers/detail').query({ email: 'not-an-email' })).status).toBe(422);
  });

  test('staff management: create, cannot demote the last admin or yourself', async () => {
    const email = `${unique('st')}@test.local`;
    const c = await admin.post('/api/admin/staff').send({ firstName: 'New', lastName: 'Staff', email, password: 'Staff12345', role: 'STAFF' });
    expect(c.status).toBe(201);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'Staff12345' })).body.data.role).toBe('STAFF');
    const me = (await admin.get('/api/auth/me')).body.data;
    expect((await admin.patch(`/api/admin/staff/${me.id}`).send({ role: 'STAFF' })).status).toBe(409);
    expect((await admin.patch(`/api/admin/staff/${me.id}`).send({ status: 'INACTIVE' })).status).toBe(409);
  });

  test('staff passwords need at least 10 characters with a letter and a number', async () => {
    const send = (password) => admin.post('/api/admin/staff').send({ firstName: 'Short', lastName: 'Pass', email: `${unique('pw')}@test.local`, password, role: 'STAFF' });
    for (const bad of ['Abc12345', 'Abcd12345', 'abcdefghij', '1234567890']) expect((await send(bad)).status).toBe(422);
    expect((await send('Abcde12345')).status).toBe(201);
  });
});

describe('Inquiries', () => {
  test('public contact form → staff inbox → reply emailed → archive', async () => {
    const mail = captureEmails();
    try {
      const subject = `Group rate ${unique()}`;
      const sent = await request(app).post('/api/inquiries').send({ name: 'Maria', email: 'maria@example.com', subject, message: 'Do you have group rates for 15 pax?' });
      expect(sent.status).toBe(201);
      const inbox = await staff.get('/api/admin/inquiries').query({ q: subject });
      const inq = inbox.body.data[0];
      expect(inq).toMatchObject({ status: 'NEW', email: 'maria@example.com' });
      const reply = await staff.patch(`/api/admin/inquiries/${inq.id}`).send({ response: 'Yes! 10% off for 10+ pax.' });
      expect(reply.body.data).toMatchObject({ status: 'IN_PROGRESS', response: 'Yes! 10% off for 10+ pax.' });
      await flush();
      expect(mail.sent.find((m) => m.to === 'maria@example.com' && m.subject.startsWith('Re:'))).toBeTruthy();
      expect(mail.sent.find((m) => m.to === 'agency@test.local' && /inquiry/i.test(m.subject))).toBeTruthy();
      // A second reply: the conversation keeps both, oldest first, with who sent them.
      const second = await staff.patch(`/api/admin/inquiries/${inq.id}`).send({ response: 'Shall I hold 15 seats for you?' });
      expect(second.body.data.response).toBe('Shall I hold 15 seats for you?');
      const thread = (await staff.get(`/api/admin/inquiries/${inq.id}`)).body.data;
      expect(thread.replies.map((r) => r.body)).toEqual(['Yes! 10% off for 10+ pax.', 'Shall I hold 15 seats for you?']);
      expect(thread.replies[0].sentBy).toBe('Staff Member');
      // The list stays light: no replies in it.
      expect(inbox.body.data[0].replies).toBeUndefined();
      await staff.patch(`/api/admin/inquiries/${inq.id}`).send({ status: 'RESOLVED' });
      expect((await staff.patch(`/api/admin/inquiries/${inq.id}/archive`).send({ archived: true })).body.data.isArchived).toBe(true);
      expect((await staff.get('/api/admin/inquiries').query({ q: subject })).body.data).toHaveLength(0);
      expect((await staff.get('/api/admin/inquiries').query({ q: subject, archived: true })).body.data).toHaveLength(1);
    } finally {
      mail.restore();
    }
  });

  test('assign to an active staff member only; unassign with null', async () => {
    const i = await prisma.inquiry.create({ data: { name: 'Ana', email: 'ana@example.com', subject: `Assign ${unique()}`, message: 'Hi' } });
    const { user: active } = await createUser('STAFF');
    const { user: gone } = await createUser('STAFF', { status: 'INACTIVE' });
    const { user: guest } = await createUser('CUSTOMER');
    const ok = await staff.patch(`/api/admin/inquiries/${i.id}`).send({ assignedToId: active.id });
    expect(ok.body.data.assignedTo.id).toBe(active.id);
    for (const id of [gone.id, guest.id]) {
      const res = await staff.patch(`/api/admin/inquiries/${i.id}`).send({ assignedToId: id });
      expect(res.status).toBe(422);
      expect(res.body.errors[0].field).toBe('assignedToId');
    }
    expect((await staff.patch(`/api/admin/inquiries/${i.id}`).send({ assignedToId: null })).body.data.assignedTo).toBeNull();
  });

  test('honeypot field blocks bots; missing fields → 422', async () => {
    expect((await request(app).post('/api/inquiries').send({ name: 'Bot', email: 'b@example.com', subject: 'x', message: 'y', website: 'http://spam' })).status).toBe(422);
    expect((await request(app).post('/api/inquiries').send({ name: 'A' })).status).toBe(422);
  });
});

describe('Reviews & testimonials', () => {
  test('only completed bookings can be reviewed, once; pending until approved; featured on homepage', async () => {
    const sch = await newSchedule();
    const { booking, guestAccessToken } = await book(sch, 1);
    const review = (body) => request(app).post(`/api/bookings/track/${booking.referenceNo}/review`).set('X-Booking-Token', guestAccessToken).send(body);
    expect((await review({ rating: 5 })).status).toBe(409);
    await prisma.booking.update({ where: { id: booking.id }, data: { status: 'COMPLETED' } });
    const r = await review({ rating: 5, comment: 'Amazing cave!' });
    expect(r.status).toBe(201);
    expect((await review({ rating: 4 })).status).toBe(409);
    expect((await request(app).get('/api/reviews/featured')).body.data.find((x) => x.id === r.body.data.id)).toBeUndefined();
    expect((await staff.patch(`/api/admin/reviews/${r.body.data.id}`).send({ isFeatured: true })).status).toBe(409); // not approved yet
    await staff.patch(`/api/admin/reviews/${r.body.data.id}`).send({ status: 'APPROVED', isFeatured: true });
    expect((await request(app).get('/api/reviews/featured')).body.data.find((x) => x.id === r.body.data.id)).toBeTruthy();
    expect((await staff.delete(`/api/admin/reviews/${r.body.data.id}`)).status).toBe(409);
  });

  test('a review needs the right private link; admin can add a Facebook testimonial', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 1);
    await prisma.booking.update({ where: { id: booking.id }, data: { status: 'COMPLETED' } });
    const r = await request(app).post(`/api/bookings/track/${booking.referenceNo}/review`).set('X-Booking-Token', 'x'.repeat(43)).send({ rating: 4 });
    expect(r.status).toBe(404);
    const t = await staff.post('/api/admin/reviews').send({ reviewerName: 'Liza (Facebook)', rating: 5, comment: 'Super sulit!' });
    expect(t.body.data).toMatchObject({ status: 'APPROVED', isFeatured: true, source: 'ADMIN' });
  });
});

describe('Settings, reports, activity log, dashboard', () => {
  test('admin updates settings (merge); unknown fields and online payments are refused', async () => {
    const res = await admin.put('/api/admin/settings/company').send({ phone: '0917 000 0000', businessHours: 'Mon–Sun 7AM–7PM' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: expect.stringMatching(/Travel and Tours/), phone: '0917 000 0000' });
    expect((await request(app).get('/api/settings/public')).body.data.company.phone).toBe('0917 000 0000');
    expect((await admin.put('/api/admin/settings/company').send({ hackerField: 1 })).status).toBe(422);
    expect((await admin.put('/api/admin/settings/booking').send({ onlinePayments: true })).status).toBe(422);
    expect((await admin.put('/api/admin/settings/nope').send({ a: 1 })).status).toBe(422);
  });

  test('social links must be full https:// links', async () => {
    for (const bad of ['javascript:alert(1)', 'http://facebook.com/travel', 'facebook.com/travel', 'https://', 'https://exa mple.com', 5]) {
      const res = await admin.put('/api/admin/settings/social').send({ facebook: bad });
      expect(res.status).toBe(422);
      expect(res.body.errors[0].field).toBe('facebook');
    }
    expect((await admin.put('/api/admin/settings/social').send({ instagram: 'data:text/html,hi' })).status).toBe(422);
    const ok = await admin.put('/api/admin/settings/social').send({ facebook: ' https://www.facebook.com/youragency ', instagram: '', youtube: null });
    expect(ok.status).toBe(200);
    expect(ok.body.data.facebook).toBe('https://www.facebook.com/youragency');
  });

  test('every report type works as JSON', async () => {
    for (const type of ['bookings', 'monthly-reservations', 'annual-reservations', 'popular-destinations', 'popular-packages', 'customers', 'payments', 'revenue']) {
      const res = await admin.get(`/api/admin/reports/${type}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ title: expect.any(String), columns: expect.any(Array), rows: expect.any(Array) });
    }
    const monthly = await admin.get('/api/admin/reports/monthly-reservations');
    expect(monthly.body.data.rows).toHaveLength(12);
    expect(monthly.body.data.totals.total).toBeGreaterThan(0);
    const revenue = await admin.get('/api/admin/reports/revenue');
    expect(Number(revenue.body.data.totals.net)).toBeGreaterThan(0);
  });

  test('exports: CSV (BOM, formula-safe), Excel (xlsx zip), PDF', async () => {
    const bin = (r, cb) => {
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    };
    const csv = await admin.get('/api/admin/reports/bookings?format=csv').buffer(true).parse(bin);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.headers['content-disposition']).toMatch(/attachment; filename="bookings-\d{4}-\d{2}-\d{2}\.csv"/);
    expect(csv.body.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(true);
    const xlsx = await admin.get('/api/admin/reports/revenue?format=xlsx').buffer(true).parse(bin);
    expect(xlsx.body.subarray(0, 2).toString()).toBe('PK');
    const pdf = await admin.get('/api/admin/reports/payments?format=pdf').buffer(true).parse(bin);
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
    expect(pdf.body.toString('latin1')).toMatch(/\/Subtype \/Image/); // the logo letterhead
    const { csvCell } = require('../src/services/reportService');
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell('-1500.00')).toBe('-1500.00');
  });

  test('PDF tables: codes read as words, and columns fit their content', () => {
    const PDFDocument = require('pdfkit');
    const { humanize, table } = require('../src/utils/pdf');
    expect(['PARTIALLY_PAID', 'GCASH', 'BANK_TRANSFER', 'CANCELLED', 'BKG-1', 'Paid', 42].map(humanize)).toEqual(['Partly paid', 'GCash', 'Bank transfer', 'Cancelled', 'BKG-1', 'Paid', 42]);
    // A long text column gives way; the money column keeps its single line.
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const start = doc.y;
    table(doc, [{ key: 'note', label: 'Note' }, { key: 'amount', label: 'Amount', type: 'money', align: 'right' }], [{ note: 'word '.repeat(200), amount: 'PHP 1,234,567.00' }], { fit: true });
    const rowH = doc.y - start;
    doc.font('Helvetica').fontSize(8.5);
    const usable = doc.page.width - 80;
    const amountW = doc.font('Helvetica-Bold').widthOfString('PHP 1,234,567.00') + 10;
    const expected = doc.font('Helvetica').heightOfString('word '.repeat(200), { width: usable - amountW - 8 });
    expect(rowH).toBeLessThan(expected + 40);
    doc.end();
  });

  test('dashboard overview has the required figures', async () => {
    const res = await staff.get('/api/admin/stats');
    expect(res.body.data.reservations).toMatchObject({ total: expect.any(Number), pending: expect.any(Number), confirmed: expect.any(Number), completed: expect.any(Number) });
    expect(res.body.data.customers).toEqual(expect.any(Number));
    expect(res.body.data).toHaveProperty('tourPackages.total');
    expect(res.body.data).toHaveProperty('destinations.total');
    expect(Number(res.body.data.revenue.total)).toBeGreaterThan(0);
    expect(res.body.data.recentBookings.length).toBeGreaterThan(0);
    expect(res.body.data.popularPackages[0].tourPackage.title).toBeTruthy();
    expect(res.body.data.monthly).toHaveLength(12);
  });

  test('activity log records admin actions with who and IP', async () => {
    const res = await admin.get('/api/admin/activity-logs').query({ action: 'BOOKING_CONFIRMED' });
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0]).toMatchObject({ user: expect.objectContaining({ email: expect.any(String) }), ipAddress: expect.any(String) });
  });
});
