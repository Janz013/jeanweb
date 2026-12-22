const crypto = require('crypto');
const { request, app, prisma, ADMIN, loginAs, newSchedule, captureEmails, flush, payTripDeposit } = require('./helpers');

const key = () => crypto.randomUUID();
const contact = { name: 'Lito Ramos', email: 'lito@example.com', phone: '09172223333' };
const postTrip = (body, k = key()) => request(app).post('/api/bookings/trips').set('Idempotency-Key', k).send({ contact, acceptTerms: true, ...body });
const getTrip = (ref, token) => request(app).get(`/api/bookings/trips/${ref}`).set('X-Booking-Token', token);
const seats = async (id) => (await prisma.tourSchedule.findUnique({ where: { id } })).reservedSlots;

let admin;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
});
afterAll(() => prisma.$disconnect());

describe('Trips: several tours in one checkout', () => {
  test('reserves every tour, one email, one private link that also opens each reservation', async () => {
    const mail = captureEmails();
    try {
      const a = await newSchedule({ daysAhead: 12 });
      const b = await newSchedule({ daysAhead: 14, price: '3000.00' });
      const res = await postTrip({ items: [{ scheduleId: a.id, numTravelers: 2 }, { scheduleId: b.id, numTravelers: 3 }], specialRequests: 'Hotel: Canvas Boutique' });
      expect(res.status).toBe(201);
      const { trip, guestAccessToken } = res.body.data;
      // One reference for the whole cart; each tour is a line of it.
      expect(trip.referenceNo).toMatch(/^OIP-\d{6}-[A-Z2-9]{6}$/);
      expect(trip.bookings.map((x) => x.referenceNo)).toEqual([`${trip.referenceNo}-1`, `${trip.referenceNo}-2`]);
      expect(trip.totalAmount).toBe('14000.00'); // 2 × 2500 + 3 × 3000 (prices computed on the server)
      for (const bk of trip.bookings) {
        expect(bk).toMatchObject({ status: 'PENDING', paymentStatus: 'UNPAID', contactEmail: 'lito@example.com', specialRequests: 'Hotel: Canvas Boutique', trip: { referenceNo: trip.referenceNo } });
        expect(bk.travelers).toEqual([expect.objectContaining({ fullName: 'Lito Ramos', isLead: true })]);
      }
      expect(JSON.stringify(res.body)).not.toMatch(/guestAccessTokenHash|idempotency/i);
      expect(await seats(a.id)).toBe(2);
      expect(await seats(b.id)).toBe(3);

      expect((await getTrip(trip.referenceNo, guestAccessToken)).body.data.bookings).toHaveLength(2);
      const own = await request(app).get(`/api/bookings/track/${trip.bookings[1].referenceNo}`).set('X-Booking-Token', guestAccessToken);
      expect(own.status).toBe(200);

      await flush();
      const toGuest = mail.sent.filter((m) => m.to === 'lito@example.com');
      expect(toGuest).toHaveLength(1);
      expect(toGuest[0].subject.startsWith(`Reservation received (${trip.referenceNo})`)).toBe(true);
      expect(toGuest[0].html).toContain(`/trips/${trip.referenceNo}?t=`);
      // One notice for the reservation (per staff member), none per tour.
      expect(await prisma.notification.count({ where: { message: { startsWith: `${trip.referenceNo}: 2 tours` } } })).toBeGreaterThan(0);
      expect(await prisma.notification.count({ where: { message: { contains: `${trip.referenceNo}-1` } } })).toBe(0);
    } finally {
      mail.restore();
    }
  });

  test('all or nothing: if one date cannot be booked, nothing is booked and that tour is named', async () => {
    const a = await newSchedule({ daysAhead: 15 });
    const full = await newSchedule({ daysAhead: 16, capacity: 1 });
    await prisma.tourSchedule.update({ where: { id: full.id }, data: { status: 'CLOSED' } });
    const before = await prisma.trip.count();
    const res = await postTrip({ items: [{ scheduleId: a.id, numTravelers: 2 }, { scheduleId: full.id, numTravelers: 2 }] });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/^Underground River Tour on .+: This schedule is no longer open for reservations$/);
    expect(res.body.errors).toEqual([{ field: 'items[1]', message: 'This schedule is no longer open for reservations' }]);
    expect(await seats(a.id)).toBe(0); // the first tour's seats were rolled back too
    expect(await prisma.trip.count()).toBe(before);
    expect(await prisma.booking.count({ where: { scheduleId: { in: [a.id, full.id] } } })).toBe(0);
  });

  test('sending the same trip twice books it once; a different person reusing the key is refused', async () => {
    const a = await newSchedule({ daysAhead: 17 });
    const k = key();
    const body = { items: [{ scheduleId: a.id, numTravelers: 1 }] };
    const [r1, r2] = await Promise.all([postTrip(body, k), postTrip(body, k)]);
    expect([r1.status, r2.status].sort()).toEqual([200, 201]);
    expect(r1.body.data.trip.referenceNo).toBe(r2.body.data.trip.referenceNo);
    expect(await seats(a.id)).toBe(1);
    // Only the newest link works.
    const latest = [r1, r2].find((r) => r.status === 200).body.data.guestAccessToken;
    expect((await getTrip(r1.body.data.trip.referenceNo, latest)).status).toBe(200);
    const other = await postTrip({ ...body, contact: { ...contact, email: 'other@example.com' } }, k);
    expect(other.status).toBe(409);
  });

  test('validation: no tours, more than 5, the same departure twice, missing contact', async () => {
    const a = await newSchedule({ daysAhead: 18 });
    expect((await postTrip({ items: [] })).status).toBe(422);
    expect((await postTrip({ items: Array.from({ length: 6 }, () => ({ scheduleId: a.id, numTravelers: 1 })) })).status).toBe(422);
    const dup = await postTrip({ items: [{ scheduleId: a.id, numTravelers: 1 }, { scheduleId: a.id, numTravelers: 2 }] });
    expect(dup.status).toBe(422);
    expect(dup.body.errors[0].field).toBe('items[1].scheduleId');
    const noContact = await request(app).post('/api/bookings/trips').set('Idempotency-Key', key()).send({ acceptTerms: true, items: [{ scheduleId: a.id, numTravelers: 1 }] });
    expect(noContact.status).toBe(422);
    expect(noContact.body.errors.map((e) => e.field)).toEqual(['contact.name', 'contact.email', 'contact.phone']);
    expect((await request(app).post('/api/bookings/trips').send({ contact, acceptTerms: true, items: [{ scheduleId: a.id, numTravelers: 1 }] })).status).toBe(422); // no Idempotency-Key
    expect(await seats(a.id)).toBe(0);
  });

  test('wrong token → 404; "find my reservation" with a trip reference emails a new trip link', async () => {
    const mail = captureEmails();
    try {
      const a = await newSchedule({ daysAhead: 19 });
      const { trip, guestAccessToken } = (await postTrip({ items: [{ scheduleId: a.id, numTravelers: 1 }] })).body.data;
      expect((await getTrip(trip.referenceNo, 'x'.repeat(43))).status).toBe(404);
      expect((await getTrip('OIP-000000-AAAAAA', guestAccessToken)).status).toBe(404);

      const wrong = await request(app).post('/api/bookings/track/lookup').send({ referenceNo: trip.referenceNo, email: 'nobody@example.com' });
      const right = await request(app).post('/api/bookings/track/lookup').send({ referenceNo: trip.referenceNo, email: 'LITO@example.com' });
      expect(wrong.body.message).toBe(right.body.message); // never reveals a match
      await flush();
      const linkMail = mail.sent.find((m) => m.subject.startsWith(`Your reservation link (${trip.referenceNo})`));
      expect(linkMail).toBeTruthy();
      const fresh = linkMail.html.match(/\?t=([A-Za-z0-9_-]+)/)[1];
      expect((await getTrip(trip.referenceNo, fresh)).status).toBe(200);
      expect((await getTrip(trip.referenceNo, guestAccessToken)).status).toBe(404); // old link stops working
    } finally {
      mail.restore();
    }
  });

  test('staff find all reservations of a trip by its reference; each is handled on its own', async () => {
    const a = await newSchedule({ daysAhead: 20 });
    const b = await newSchedule({ daysAhead: 21 });
    const { trip } = (await postTrip({ items: [{ scheduleId: a.id, numTravelers: 1 }, { scheduleId: b.id, numTravelers: 1 }] })).body.data;
    const list = await admin.get('/api/admin/bookings').query({ q: trip.referenceNo });
    expect(list.body.data.map((x) => x.referenceNo).sort()).toEqual(trip.bookings.map((x) => x.referenceNo).sort());
    const [first] = trip.bookings;
    expect((await admin.get(`/api/admin/bookings/${first.id}`)).body.data.trip).toEqual({ referenceNo: trip.referenceNo, id: expect.any(Number), tours: 2 });
    const rej = await admin.patch(`/api/admin/bookings/${first.id}/status`).send({ status: 'REJECTED', remarks: 'Boat full' });
    expect(rej.status).toBe(200);
    expect(await seats(a.id)).toBe(0);
    expect(await seats(b.id)).toBe(1); // the other tour is untouched
  });

  describe('staff handle the whole reservation at once', () => {
    async function cart(days = [30, 32]) {
      const a = await newSchedule({ daysAhead: days[0] });
      const b = await newSchedule({ daysAhead: days[1], price: '3000.00' });
      const { trip } = (await postTrip({ items: [{ scheduleId: a.id, numTravelers: 2 }, { scheduleId: b.id, numTravelers: 1 }] })).body.data;
      const id = (await prisma.trip.findUnique({ where: { referenceNo: trip.referenceNo } })).id;
      return { id, trip, a, b };
    }

    test('one reservation with its tours and totals', async () => {
      const { id, trip } = await cart();
      const res = await admin.get(`/api/admin/trips/${id}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ referenceNo: trip.referenceNo, status: 'PENDING', paymentStatus: 'UNPAID', totalAmount: '8000.00', amountPaid: '0.00', balance: '8000.00', travelers: 3 });
      expect(res.body.data.bookings.map((x) => x.referenceNo)).toEqual([`${trip.referenceNo}-1`, `${trip.referenceNo}-2`]);
      expect((await admin.get('/api/admin/trips/999999')).status).toBe(404);
      expect((await request(app).get(`/api/admin/trips/${id}`)).status).toBe(401);
    });

    test('accept all asks for the 50% deposit of every tour; confirm waits for it', async () => {
      const { id, trip } = await cart();
      expect((await admin.get(`/api/admin/trips/${id}`)).body.data).toMatchObject({ depositAmount: '4000.00', depositDue: '4000.00', accepted: false });
      const early = await admin.patch(`/api/admin/trips/${id}/status`).send({ status: 'CONFIRMED' });
      expect(early.status).toBe(409);
      expect(early.body.message).toMatch(/50% deposit/);
      const mail = captureEmails();
      try {
        const res = await admin.patch(`/api/admin/trips/${id}/status`).send({ status: 'ACCEPTED' });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ status: 'PENDING', accepted: true });
        await flush();
        const toGuest = mail.sent.filter((m) => m.to === 'lito@example.com');
        expect(toGuest.map((m) => m.subject)).toEqual([`Reservation accepted (${trip.referenceNo})`]);
        expect(toGuest[0].html).toContain('₱4,000');
        // Its button opens the whole reservation with a fresh private link.
        expect(toGuest[0].html).toContain(`/trips/${trip.referenceNo}?t=`);
        expect(toGuest[0].html).not.toContain('Ways to pay');
      } finally {
        mail.restore();
      }
      expect((await admin.patch(`/api/admin/trips/${id}/status`).send({ status: 'ACCEPTED' })).status).toBe(409);
      // Deposit for the first tour only: only that one can be confirmed.
      const pay = (amount) => admin.post(`/api/admin/trips/${id}/payments`).send({ amount, method: 'GCASH', paymentDate: new Date().toISOString().slice(0, 10) });
      await pay('2500.00');
      const one = await admin.patch(`/api/admin/trips/${id}/status`).send({ status: 'CONFIRMED' });
      expect(one.body.message).toBe('1 tour(s) confirmed; 1 left as they were');
      expect(one.body.data.bookings.map((x) => x.status)).toEqual(['CONFIRMED', 'PENDING']);
    });

    test('confirm all: every tour confirmed, one email; reject needs a reason', async () => {
      const { id, trip } = await cart();
      expect((await admin.patch(`/api/admin/trips/${id}/status`).send({ status: 'REJECTED' })).status).toBe(422);
      await payTripDeposit(id);
      const mail = captureEmails();
      try {
        const res = await admin.patch(`/api/admin/trips/${id}/status`).send({ status: 'CONFIRMED' });
        expect(res.status).toBe(200);
        expect(res.body.message).toBe('Reservation confirmed');
        expect(res.body.data.bookings.map((x) => x.status)).toEqual(['CONFIRMED', 'CONFIRMED']);
        await flush();
        const toGuest = mail.sent.filter((m) => m.to === 'lito@example.com');
        expect(toGuest).toHaveLength(1);
        expect(toGuest[0].subject).toBe(`Reservation confirmed (${trip.referenceNo})`);
        expect(toGuest[0].html).toContain(`${trip.referenceNo}-2`);
      } finally {
        mail.restore();
      }
      // Nothing left to confirm.
      expect((await admin.patch(`/api/admin/trips/${id}/status`).send({ status: 'CONFIRMED' })).status).toBe(409);
    });

    test('cancel all leaves a tour that was already cancelled alone and says so', async () => {
      const { id, trip, a, b } = await cart();
      await admin.patch(`/api/admin/bookings/${trip.bookings[0].id}/status`).send({ status: 'CANCELLED' });
      const res = await admin.patch(`/api/admin/trips/${id}/status`).send({ status: 'CANCELLED', remarks: 'Typhoon' });
      expect(res.status).toBe(200);
      expect(res.body.message).toBe('1 tour(s) cancelled; 1 left as they were');
      expect(await seats(a.id)).toBe(0);
      expect(await seats(b.id)).toBe(0);
    });

    test('one payment is split over the tours: deposits first, then earliest first, never more than the balance', async () => {
      const { id, trip } = await cart();
      const pay = (amount) => admin.post(`/api/admin/trips/${id}/payments`).send({ amount, method: 'GCASH', paymentDate: new Date().toISOString().slice(0, 10), transactionReference: 'GC-1' });
      const over = await pay('8000.01');
      expect(over.status).toBe(422);
      expect(over.body.errors[0].field).toBe('amount');

      const mail = captureEmails();
      try {
        const res = await pay('6000.00');
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({ amountPaid: '6000.00', balance: '2000.00', paymentStatus: 'PARTIALLY_PAID' });
        const [first, second] = res.body.data.bookings;
        // Deposits ₱2,500 + ₱1,500 first, then ₱2,000 more on the earliest tour.
        expect(first).toMatchObject({ referenceNo: `${trip.referenceNo}-1`, amountPaid: '4500.00', paymentStatus: 'PARTIALLY_PAID' });
        expect(second).toMatchObject({ amountPaid: '1500.00', paymentStatus: 'PARTIALLY_PAID', depositDue: '0.00' });
        expect(second.payments[0].notes).toBe(`Part of one ₱6000.00 payment for ${trip.referenceNo}`);
        await flush();
        expect(mail.sent.filter((m) => m.to === 'lito@example.com').map((m) => m.subject)).toEqual([`Payment recorded (${trip.referenceNo})`]);
      } finally {
        mail.restore();
      }
      const rest = await pay('2000.00');
      expect(rest.body.data).toMatchObject({ balance: '0.00', paymentStatus: 'PAID' });
      expect((await admin.post(`/api/admin/trips/${id}/payments`).send({ type: 'REFUND', amount: '100.00', method: 'GCASH', paymentDate: new Date().toISOString().slice(0, 10) })).status).toBe(422);
    });

    test('one slip for the whole reservation', async () => {
      const { id } = await cart();
      const res = await admin.get(`/api/admin/trips/${id}/print`).buffer(true).parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/pdf/);
      expect(res.body.subarray(0, 4).toString()).toBe('%PDF');
    });

    test('the staff list carries the reservation each tour belongs to', async () => {
      const { id, trip } = await cart();
      const list = await admin.get('/api/admin/bookings').query({ q: trip.referenceNo });
      expect(list.body.data.map((x) => x.trip)).toEqual([
        { id, referenceNo: trip.referenceNo, tours: 2 },
        { id, referenceNo: trip.referenceNo, tours: 2 },
      ]);
    });
  });
});
