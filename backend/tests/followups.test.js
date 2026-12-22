const crypto = require('crypto');
const { request, app, prisma, ADMIN, loginAs, newSchedule, bookingBody, captureEmails, flush, payDeposit } = require('./helpers');
const reminders = require('../src/services/reminderService');

let admin;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
});

const book = async (sch, n = 2, extra = {}) => {
  const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, n, { travelers: undefined, ...extra }));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data;
};
// Confirming needs the 50% deposit first.
const confirm = async (id) => {
  await payDeposit(id);
  return admin.patch(`/api/admin/bookings/${id}/status`).send({ status: 'CONFIRMED' });
};
const accept = (id) => admin.patch(`/api/admin/bookings/${id}/status`).send({ status: 'ACCEPTED' });
const track = (ref, token) => request(app).get(`/api/bookings/track/${ref}`).set('X-Booking-Token', token);

describe('"I\'ve paid" (payment claim)', () => {
  const claim = (ref, token, body) => request(app).post(`/api/bookings/track/${ref}/payment-claim`).set('X-Booking-Token', token).send(body);

  test('the customer reports a payment; staff are notified; recording a payment clears it', async () => {
    const sch = await newSchedule();
    const { booking, guestAccessToken } = await book(sch);
    expect((await claim(booking.referenceNo, 'x'.repeat(43), { reference: 'W123' })).status).toBe(404);
    expect((await claim(booking.referenceNo, guestAccessToken, { reference: '' })).status).toBe(422);
    const over = await claim(booking.referenceNo, guestAccessToken, { reference: 'W123', amount: 999999 });
    expect(over.status).toBe(422);
    expect(over.body.errors[0].field).toBe('amount');

    const res = await claim(booking.referenceNo, guestAccessToken, { reference: ' WISE-778 ', amount: 1000, note: 'Paid from Germany' });
    expect(res.status).toBe(200);
    expect(res.body.data.paymentClaim).toMatchObject({ reference: 'WISE-778', amount: '1000.00', note: 'Paid from Germany' });
    await flush();
    expect(await prisma.notification.count({ where: { title: 'Customer says they paid', message: { contains: booking.referenceNo } } })).toBeGreaterThan(0);

    const list = await admin.get('/api/admin/bookings?flag=payment_claim');
    expect(list.body.data.map((b) => b.id)).toContain(booking.id);
    expect((await admin.get('/api/admin/stats')).body.data.attention.paymentClaims).toBeGreaterThan(0);

    // The customer can tell us about the deposit before the reservation is confirmed.
    const paid = await admin.post(`/api/admin/bookings/${booking.id}/payments`).send({ amount: 1000, method: 'WISE', paymentDate: new Date().toISOString().slice(0, 10), transactionReference: 'WISE-778' });
    expect(paid.status).toBe(201);
    expect((await track(booking.referenceNo, guestAccessToken)).body.data.paymentClaim).toBeNull();
  });

  test('staff can dismiss it; a fully paid or cancelled reservation cannot claim', async () => {
    const sch = await newSchedule();
    const { booking, guestAccessToken } = await book(sch, 1);
    await claim(booking.referenceNo, guestAccessToken, { reference: 'GC-1' });
    const res = await admin.post(`/api/admin/bookings/${booking.id}/payment-claim/dismiss`);
    expect(res.status).toBe(200);
    expect(res.body.data.paymentClaim).toBeNull();
    expect(await prisma.activityLog.count({ where: { action: 'PAYMENT_CLAIM_DISMISSED', entityId: booking.id } })).toBe(1);

    await request(app).post(`/api/bookings/track/${booking.referenceNo}/cancel`).set('X-Booking-Token', guestAccessToken).send({});
    expect((await claim(booking.referenceNo, guestAccessToken, { reference: 'GC-2' })).status).toBe(409);
  });
});

describe('Cancellation requests', () => {
  const ask = (ref, token, reason) => request(app).post(`/api/bookings/track/${ref}/cancel-request`).set('X-Booking-Token', token).send({ reason });

  const pkgSlug = 'underground-river-tour';
  beforeAll(() => prisma.tourPackage.update({ where: { slug: pkgSlug }, data: { cancellationCutoffDays: 7 } }));
  afterAll(() => prisma.tourPackage.update({ where: { slug: pkgSlug }, data: { cancellationCutoffDays: 1 } }));

  test('only after the online cutoff; staff approve or decline', async () => {
    const early = await book(await newSchedule({ daysAhead: 30 }), 1);
    expect((await ask(early.booking.referenceNo, early.guestAccessToken)).status).toBe(409); // can still cancel online

    const sch = await newSchedule({ daysAhead: 2 });
    const a = await book(sch, 1);
    await confirm(a.booking.id);
    const res = await ask(a.booking.referenceNo, a.guestAccessToken, 'Flight changed');
    expect(res.status).toBe(200);
    expect(res.body.data.cancelRequest.reason).toBe('Flight changed');
    expect((await admin.get('/api/admin/bookings?flag=cancel_request')).body.data.map((b) => b.id)).toContain(a.booking.id);

    const mail = captureEmails();
    try {
      const declined = await admin.post(`/api/admin/bookings/${a.booking.id}/cancel-request`).send({ approve: false, remarks: 'Too close to the tour' });
      expect(declined.status).toBe(200);
      expect(declined.body.data.status).toBe('CONFIRMED');
      expect(declined.body.data.cancelRequest).toBeNull();
      await flush();
      expect(mail.sent.find((m) => m.subject.startsWith('About your cancellation request')).html).toContain('Too close to the tour');
    } finally {
      mail.restore();
    }

    await ask(a.booking.referenceNo, a.guestAccessToken, 'Please, family emergency');
    const approved = await admin.post(`/api/admin/bookings/${a.booking.id}/cancel-request`).send({ approve: true });
    expect(approved.body.data.status).toBe('CANCELLED');
    expect((await admin.post(`/api/admin/bookings/${a.booking.id}/cancel-request`).send({ approve: true })).status).toBe(409);
  });
});

describe('Pick-up time', () => {
  test('staff set a pick-up time; it shows to the customer and in emails', async () => {
    const sch = await newSchedule();
    const { booking, guestAccessToken } = await book(sch, 1);
    expect((await admin.patch(`/api/admin/bookings/${booking.id}/pickup-time`).send({ pickupTime: '25:00' })).status).toBe(422);
    const mail = captureEmails();
    try {
      expect((await admin.patch(`/api/admin/bookings/${booking.id}/pickup-time`).send({ pickupTime: '06:45' })).body.data.pickupTime).toBe('06:45');
      expect((await track(booking.referenceNo, guestAccessToken)).body.data.pickupTime).toBe('06:45');
      await confirm(booking.id);
      await flush();
      expect(mail.sent.find((m) => m.subject.startsWith('Reservation confirmed')).html).toContain('Pick-up at 6:45 AM');
    } finally {
      mail.restore();
    }
    expect((await admin.patch(`/api/admin/bookings/${booking.id}/pickup-time`).send({ pickupTime: null })).body.data.pickupTime).toBeNull();
  });

  test('partner-agency transfers are gone (no seat limit, so nothing is over capacity)', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch, 3);
    expect((await admin.patch(`/api/admin/bookings/${booking.id}/transfer`).send({ transferredTo: 'Sister Tours' })).status).toBe(404);
    expect((await admin.get(`/api/admin/bookings/${booking.id}`)).body.data).not.toHaveProperty('transfer');
  });
});

describe('Departure manifest', () => {
  test('is a PDF for staff only', async () => {
    const sch = await newSchedule();
    await book(sch, 2, { meetingPlace: 'Hotel Centro' });
    const res = await admin.get(`/api/admin/schedules/${sch.id}/manifest`).buffer(true).parse((r, cb) => {
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
    const raw = res.body.toString('latin1');
    expect(raw).toMatch(/\/Subtype \/Image/); // the logo letterhead
    expect(raw.match(/\/Type \/Page\b(?!s)/g)).toHaveLength(1); // one booking: one page, no blank page
    expect((await request(app).get(`/api/admin/schedules/${sch.id}/manifest`)).status).toBe(401);
    expect((await admin.get('/api/admin/schedules/99999999/manifest')).status).toBe(404);
  });
});

describe('Reminder emails', () => {
  test('trip reminder the day before, once', async () => {
    const sch = await newSchedule({ daysAhead: 1 });
    const { booking } = await book(sch, 1, { meetingPlace: 'Canvas Hotel' });
    await confirm(booking.id);
    const mail = captureEmails();
    try {
      await reminders.sendTripReminders();
      await flush();
      const mine = mail.sent.filter((m) => m.subject === `Your tour is tomorrow (${booking.referenceNo})`);
      expect(mine).toHaveLength(1);
      expect(mine[0].html).toContain('Canvas Hotel');
      await reminders.sendTripReminders();
      await flush();
      expect(mail.sent.filter((m) => m.subject === `Your tour is tomorrow (${booking.referenceNo})`)).toHaveLength(1);
    } finally {
      mail.restore();
    }
  });

  test('a reminder that fails to send is tried again on the next run', async () => {
    const sch = await newSchedule({ daysAhead: 1 });
    const { booking } = await book(sch, 1);
    await confirm(booking.id);
    const subject = `Your tour is tomorrow (${booking.referenceNo})`;
    const mailer = require('../src/config/mailer');
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    // First run: the mail service is down for this email.
    const spy = jest.spyOn(mailer, 'sendMail').mockImplementation(async (msg) => {
      if (msg.subject === subject) throw Object.assign(new Error('Google refused the Gmail sign-in (invalid_grant)'), { code: 'GMAIL_INVALID_GRANT' });
      return { messageId: 'test' };
    });
    try {
      await reminders.sendTripReminders();
      expect((await prisma.booking.findUnique({ where: { id: booking.id } })).tripReminderSentAt).toBeNull();
    } finally {
      spy.mockRestore();
      errors.mockRestore();
    }
    // Next run: it works, and the reminder is sent once and marked as sent.
    const mail = captureEmails();
    try {
      await reminders.sendTripReminders();
      await reminders.sendTripReminders();
      expect(mail.sent.filter((m) => m.subject === subject)).toHaveLength(1);
      expect((await prisma.booking.findUnique({ where: { id: booking.id } })).tripReminderSentAt).not.toBeNull();
    } finally {
      mail.restore();
    }
  });

  test('deposit reminder a few days before while an accepted reservation waits for it; not when the customer said they paid', async () => {
    const sch = await newSchedule({ daysAhead: 2 });
    const unpaid = await book(sch, 1);
    const claimed = await book(sch, 1);
    const pending = await book(sch, 1); // not accepted yet: nothing to pay
    const confirmed = await book(sch, 1); // deposit paid: the rest is paid in person
    // Told us they paid (with the first email's link, before accepting replaced it).
    expect((await request(app).post(`/api/bookings/track/${claimed.booking.referenceNo}/payment-claim`).set('X-Booking-Token', claimed.guestAccessToken).send({ reference: 'BANK-1' })).status).toBe(200);
    await accept(unpaid.booking.id);
    await accept(claimed.booking.id);
    await confirm(confirmed.booking.id);
    const mail = captureEmails();
    try {
      await reminders.sendPaymentReminders();
      await flush();
      const subjects = mail.sent.map((m) => m.subject);
      expect(subjects).toContain(`Payment reminder (${unpaid.booking.referenceNo})`);
      expect(subjects).not.toContain(`Payment reminder (${claimed.booking.referenceNo})`);
      expect(subjects).not.toContain(`Payment reminder (${pending.booking.referenceNo})`);
      expect(subjects).not.toContain(`Payment reminder (${confirmed.booking.referenceNo})`);
      expect(mail.sent.find((m) => m.subject === `Payment reminder (${unpaid.booking.referenceNo})`).html).toMatch(/50% deposit/);
    } finally {
      mail.restore();
    }
  });
});

describe('Tour FAQs and what to bring', () => {
  test('are saved and shown on the public tour page; empty clears them', async () => {
    const pkg = await prisma.tourPackage.findUniqueOrThrow({ where: { slug: 'underground-river-tour' } });
    const bad = await admin.patch(`/api/admin/tours/${pkg.id}`).send({ faqs: [{ question: 'Is lunch included?', answer: '' }] });
    expect(bad.status).toBe(422);
    const res = await admin.patch(`/api/admin/tours/${pkg.id}`).send({ whatToBring: 'Valid ID\nSunscreen', faqs: [{ question: ' Is lunch included? ', answer: 'Yes, a buffet lunch.' }] });
    expect(res.status).toBe(200);
    const pub = await request(app).get(`/api/tours/${pkg.slug}`);
    expect(pub.body.data.whatToBring).toBe('Valid ID\nSunscreen');
    expect(pub.body.data.faqs).toEqual([{ question: 'Is lunch included?', answer: 'Yes, a buffet lunch.' }]);
    await admin.patch(`/api/admin/tours/${pkg.id}`).send({ whatToBring: null, faqs: [] });
    const cleared = await request(app).get(`/api/tours/${pkg.slug}`);
    expect(cleared.body.data.faqs).toEqual([]);
    expect(cleared.body.data.whatToBring).toBeNull();
  });
});

describe('Exchange rates (display only)', () => {
  test('admin sets rates; they are public; bad values are refused', async () => {
    expect((await admin.put('/api/admin/settings/company').send({ exchangeRates: [{ code: 'XYZ', rate: 1 }] })).status).toBe(422);
    expect((await admin.put('/api/admin/settings/company').send({ exchangeRates: [{ code: 'USD', rate: 0 }] })).status).toBe(422);
    expect((await admin.put('/api/admin/settings/company').send({ exchangeRates: [{ code: 'USD', rate: 58 }, { code: 'USD', rate: 59 }] })).status).toBe(422);
    const ok = await admin.put('/api/admin/settings/company').send({ exchangeRates: [{ code: 'USD', rate: '58.5' }, { code: 'EUR', rate: 63 }] });
    expect(ok.status).toBe(200);
    const pub = await request(app).get('/api/settings/public');
    expect(pub.body.data.company.exchangeRates).toEqual([{ code: 'USD', rate: 58.5 }, { code: 'EUR', rate: 63 }]);
    await admin.put('/api/admin/settings/company').send({ exchangeRates: [] });
  });
});

describe('Spam trap', () => {
  test('a filled-in hidden field is refused for reservations and trips', async () => {
    const sch = await newSchedule();
    const one = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 1, { travelers: undefined, website: 'http://spam.example' }));
    expect(one.status).toBe(422);
    const trip = await request(app).post('/api/bookings/trips').set('Idempotency-Key', crypto.randomUUID()).send({ items: [{ scheduleId: sch.id, numTravelers: 1 }], contact: { name: 'Bot', email: 'bot@example.com', phone: '09171234567' }, website: 'x' });
    expect(trip.status).toBe(422);
    const ok = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 1, { travelers: undefined, website: '' }));
    expect(ok.status).toBe(201);
  });
});
