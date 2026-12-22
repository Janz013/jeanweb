const crypto = require('crypto');
const { request, app, prisma, ADMIN, loginAs, newSchedule, bookingBody, captureEmails, flush, ymdOf, today } = require('./helpers');

const WISE = 'https://wise.com/pay/business/onitpalawan';
let admin;
let original;

const book = async (sch, n, email) => {
  const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, n, { contact: { name: 'Anna Schmidt', email, phone: '+49 151 2345 6789' } }));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data.booking;
};
const setWise = (option) => admin.put('/api/admin/settings/payment_instructions').send({ options: [{ method: 'GCASH', label: 'GCash' }, { method: 'WISE', label: 'Wise', ...option }] });

beforeAll(async () => {
  admin = await loginAs(ADMIN);
  original = await prisma.websiteSetting.findUnique({ where: { key: 'payment_instructions' } });
});

afterAll(async () => {
  if (original) await prisma.websiteSetting.update({ where: { key: 'payment_instructions' }, data: { value: original.value } });
  else await prisma.websiteSetting.deleteMany({ where: { key: 'payment_instructions' } });
});

describe('Wise payment link', () => {
  test('only a real Wise link is accepted, and only on the Wise option', async () => {
    for (const bad of ['https://evil.example.com/pay', 'javascript:alert(1)', 'http://wise.com/pay/business/x', 'https://wise.com.evil.io/pay/x', `${WISE}?amount=1`]) {
      const res = await setWise({ paymentLink: bad });
      expect(res.status).toBe(422);
      expect(res.body.errors[0].field).toBe('options[1].paymentLink');
    }
    const onGcash = await admin.put('/api/admin/settings/payment_instructions').send({ options: [{ method: 'GCASH', label: 'GCash', paymentLink: WISE }] });
    expect(onGcash.status).toBe(422);
    const ok = await setWise({ paymentLink: WISE, prefillAmount: true });
    expect(ok.status).toBe(200);
    expect((await request(app).get('/api/settings/public')).body.data.payment_instructions.options[1].paymentLink).toBe(WISE);
  });

  test('the accepted email has no payment methods: its button opens the reservation page, where the customer pays', async () => {
    await setWise({ paymentLink: WISE, prefillAmount: true });
    const sch = await newSchedule({ price: '2500.00' });
    const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 2, { contact: { name: 'Anna Schmidt', email: 'anna.wise@example.com', phone: '+49 151 2345 6789' } }));
    const { booking, guestAccessToken: firstToken } = res.body.data;
    const mail = captureEmails();
    try {
      expect((await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'ACCEPTED' })).status).toBe(200);
      await flush();
      const msg = mail.sent.find((m) => m.to === 'anna.wise@example.com' && /accepted/i.test(m.subject));
      expect(msg.html).not.toContain('Pay with Wise');
      expect(msg.html).not.toContain(WISE);
      expect(msg.html).toContain('₱2,500.00');
      expect(msg.html).toContain('View your reservation and pay');
      const token = msg.html.match(new RegExp(`/bookings/track/${booking.referenceNo}\\?t=([\\w-]+)`))[1];
      const track = (t) => request(app).get(`/api/bookings/track/${booking.referenceNo}`).set('X-Booking-Token', t);
      expect((await track(token)).status).toBe(200);
      // The link from the first email no longer works.
      expect((await track(firstToken)).status).toBe(404);
    } finally {
      mail.restore();
    }
  });

  test('staff record a Wise payment; the revenue report has a Wise column', async () => {
    const sch = await newSchedule({ price: '2500.00' });
    const booking = await book(sch, 1, 'anna.paid@example.com');
    await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'ACCEPTED' });
    const pay = await admin.post(`/api/admin/bookings/${booking.id}/payments`).send({ amount: '2500.00', method: 'WISE', paymentDate: ymdOf(today()), transactionReference: 'WISE-TRANSFER-123' });
    expect(pay.status).toBe(201);
    const rep = await admin.get('/api/admin/reports/revenue');
    expect(rep.body.data.columns.map((c) => c.key)).toContain('wise');
    expect(Number(rep.body.data.totals.wise)).toBeGreaterThanOrEqual(2500);
  });
});

describe('GCash QR code and bank details', () => {
  const QR = '/api/uploads/site/gcash-qr.png';
  const LOCAL = [
    { method: 'GCASH', label: 'GCash', accountName: 'Juan Dela Cruz', accountNumber: '0917 123 4567', qrUrl: QR },
    { method: 'BANK_TRANSFER', label: 'BPI', bankName: 'BPI', accountName: 'Juan Dela Cruz', accountNumber: '1234-5678-90' },
  ];

  test('a QR code must be an uploaded image, on a method that can be scanned', async () => {
    for (const bad of ['javascript:alert(1)', 'http://example.com/qr.png', '/etc/passwd', 'data:image/png;base64,AAAA']) {
      const res = await admin.put('/api/admin/settings/payment_instructions').send({ options: [{ method: 'GCASH', label: 'GCash', qrUrl: bad }] });
      expect(res.status).toBe(422);
      expect(res.body.errors[0].field).toBe('options[0].qrUrl');
    }
    expect((await admin.put('/api/admin/settings/payment_instructions').send({ options: [{ method: 'CASH', label: 'Cash', qrUrl: QR }] })).status).toBe(422);
    const ok = await admin.put('/api/admin/settings/payment_instructions').send({ options: LOCAL });
    expect(ok.status).toBe(200);
    expect((await request(app).get('/api/settings/public')).body.data.payment_instructions.options[0]).toMatchObject({ qrUrl: QR, accountNumber: '0917 123 4567' });
  });

  test('a payment logo must be an uploaded image and is shown to customers', async () => {
    const LOGO = 'https://res.cloudinary.com/demo/image/upload/v1/site/gcash-logo.png';
    for (const bad of ['javascript:alert(1)', 'http://example.com/logo.png', 'data:image/png;base64,AAAA']) {
      const res = await admin.put('/api/admin/settings/payment_instructions').send({ options: [{ method: 'CASH', label: 'Cash', logoUrl: bad }] });
      expect(res.status).toBe(422);
      expect(res.body.errors[0].field).toBe('options[0].logoUrl');
    }
    const ok = await admin.put('/api/admin/settings/payment_instructions').send({ options: [{ ...LOCAL[0], logoUrl: LOGO }, { method: 'CASH', label: 'Cash', logoUrl: null }] });
    expect(ok.status).toBe(200);
    expect((await request(app).get('/api/settings/public')).body.data.payment_instructions.options[0]).toMatchObject({ logoUrl: LOGO });
  });

  test('the accepted email does not list the GCash and bank details (they are on the reservation page)', async () => {
    await admin.put('/api/admin/settings/payment_instructions').send({ options: LOCAL });
    const sch = await newSchedule({ price: '1500.00' });
    const booking = await book(sch, 1, 'anna.gcash@example.com');
    const mail = captureEmails();
    try {
      await admin.patch(`/api/admin/bookings/${booking.id}/status`).send({ status: 'ACCEPTED' });
      await flush();
      const html = mail.sent.find((m) => m.to === 'anna.gcash@example.com' && /accepted/i.test(m.subject)).html;
      expect(html).not.toContain('Ways to pay');
      expect(html).not.toContain('0917 123 4567');
      expect(html).not.toContain('1234-5678-90');
      expect(html).toContain('₱1,500.00');
      expect(html).not.toContain('Pay with Wise');
    } finally {
      mail.restore();
    }
  });
});
