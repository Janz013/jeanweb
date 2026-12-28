/** "I've paid" with a screenshot: kept privately, shown only to staff, deleted once handled. */
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// The screenshots of this test go to their own folder, removed at the end.
const DIR = path.join(os.tmpdir(), `travel-proof-test-${process.pid}`);
process.env.PRIVATE_UPLOAD_DIR = DIR;

const { request, app, prisma, ADMIN, loginAs, newStaff, newSchedule, bookingBody, captureEmails, flush, addDays, today, ymdOf } = require('./helpers');

// A real PNG (the email logo) stands in for a payment screenshot.
const PNG = fs.readFileSync(path.join(__dirname, '..', 'assets', 'brand', 'logo-email.png'));
const files = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []);

let admin;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
});
afterAll(async () => {
  await flush();
  fs.rmSync(DIR, { recursive: true, force: true });
  await prisma.$disconnect();
});

const book = async () => {
  const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(await newSchedule(), 2));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data;
};
const claimWith = (ref, token, fields = {}, file = PNG, name = 'screenshot.png') => {
  const req = request(app).post(`/api/bookings/track/${ref}/payment-claim`).set('X-Booking-Token', token);
  for (const [k, v] of Object.entries(fields)) req.field(k, String(v));
  return file ? req.attach('proof', file, name) : req;
};
const proofOf = async (id) => (await prisma.booking.findUnique({ where: { id }, select: { paymentClaimProof: true } })).paymentClaimProof;

test('a screenshot is kept privately, shown only to staff, and deleted when the payment is recorded', async () => {
  const { booking, guestAccessToken } = await book();
  const mail = captureEmails();
  try {
    // A screenshot alone is enough (no reference).
    const res = await claimWith(booking.referenceNo, guestAccessToken, { amount: 1000 });
    expect(res.status).toBe(200);
    expect(res.body.data.paymentClaim).toMatchObject({ reference: null, amount: '1000.00', hasProof: true });
    const key = await proofOf(booking.id);
    expect(key).toMatch(/^local:[a-f0-9]{32}\.png$/);
    expect(files()).toContain(key.slice('local:'.length));

    // Not at any public address: the uploads folder does not serve it, and the customer's API does not show where it is.
    expect(JSON.stringify(res.body)).not.toContain(key.slice('local:'.length));
    expect((await request(app).get(`/api/uploads/${key.slice('local:'.length)}`)).status).toBe(404);

    // Staff can open it; others cannot.
    const view = await admin.get(`/api/admin/bookings/${booking.id}/payment-proof`);
    expect(view.status).toBe(200);
    expect(view.headers['content-type']).toBe('image/png');
    expect(view.headers['cache-control']).toBe('private, no-store');
    expect(Buffer.compare(view.body, PNG)).toBe(0);
    expect((await (await newStaff()).get(`/api/admin/bookings/${booking.id}/payment-proof`)).status).toBe(200);
    expect((await request(app).get(`/api/admin/bookings/${booking.id}/payment-proof`)).status).toBe(401);

    // The email to staff says there is a screenshot (it is not attached).
    await flush();
    const msg = mail.sent.find((m) => m.subject === `Payment to check: ${booking.referenceNo}`);
    if (msg) {
      expect(msg.html).toContain('screenshot of the payment');
      expect(msg.html).toContain('not given');
      expect(msg.attachments ?? []).toHaveLength(0);
    }

    // Changing the details without a new screenshot keeps it.
    const again = await claimWith(booking.referenceNo, guestAccessToken, { reference: 'GC-555' }, null);
    expect(again.status).toBe(200);
    expect(again.body.data.paymentClaim).toMatchObject({ reference: 'GC-555', hasProof: true });
    expect(await proofOf(booking.id)).toBe(key);

    // A new screenshot replaces the old one (the old file is deleted).
    const third = await claimWith(booking.referenceNo, guestAccessToken, { reference: 'GC-556' });
    expect(third.status).toBe(200);
    const key2 = await proofOf(booking.id);
    expect(key2).not.toBe(key);
    await flush();
    expect(files()).not.toContain(key.slice('local:'.length));
    expect(files()).toContain(key2.slice('local:'.length));

    // Recording the payment clears the claim and deletes the screenshot.
    const pay = await admin.post(`/api/admin/bookings/${booking.id}/payments`).send({ amount: '1000', method: 'GCASH', paymentDate: ymdOf(today()) });
    expect(pay.status).toBe(201);
    const b = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(b.paymentClaimedAt).toBeNull();
    expect(b.paymentClaimProof).toBeNull();
    await flush();
    expect(files()).not.toContain(key2.slice('local:'.length));
    expect((await admin.get(`/api/admin/bookings/${booking.id}/payment-proof`)).status).toBe(404);
  } finally {
    mail.restore();
  }
});

test('"Not received" deletes the screenshot too', async () => {
  const { booking, guestAccessToken } = await book();
  expect((await claimWith(booking.referenceNo, guestAccessToken, { reference: 'W-1' })).status).toBe(200);
  const key = await proofOf(booking.id);
  expect((await admin.post(`/api/admin/bookings/${booking.id}/payment-claim/dismiss`)).status).toBe(200);
  expect(await proofOf(booking.id)).toBeNull();
  await flush();
  expect(files()).not.toContain(key.slice('local:'.length));
});

test('deleting a past reservation deletes its screenshot', async () => {
  const { booking, guestAccessToken } = await book();
  expect((await claimWith(booking.referenceNo, guestAccessToken, { reference: 'W-2' })).status).toBe(200);
  const key = await proofOf(booking.id);
  await prisma.booking.update({ where: { id: booking.id }, data: { travelDate: addDays(today(), -3) } });
  expect((await admin.post('/api/admin/past-reservations/delete').send({ ids: [booking.id] })).status).toBe(200);
  await flush();
  expect(files()).not.toContain(key.slice('local:'.length));
});

test('needs a reference or a screenshot, and only real images', async () => {
  const { booking, guestAccessToken } = await book();
  const none = await claimWith(booking.referenceNo, guestAccessToken, { note: 'paid' }, null);
  expect(none.status).toBe(422);
  expect(none.body.errors[0].field).toBe('reference');
  const fake = await claimWith(booking.referenceNo, guestAccessToken, { reference: 'X1' }, Buffer.from('not an image at all'), 'receipt.png');
  expect(fake.status).toBe(400);
  const pdf = await claimWith(booking.referenceNo, guestAccessToken, { reference: 'X1' }, Buffer.from('%PDF-1.4'), 'receipt.pdf');
  expect(pdf.status).toBe(400);
  expect((await prisma.booking.findUnique({ where: { id: booking.id } })).paymentClaimedAt).toBeNull();
  // A reference alone still works, as JSON.
  const plain = await request(app).post(`/api/bookings/track/${booking.referenceNo}/payment-claim`).set('X-Booking-Token', guestAccessToken).send({ reference: 'GC-1' });
  expect(plain.status).toBe(200);
  expect(plain.body.data.paymentClaim).toMatchObject({ reference: 'GC-1', hasProof: false });
});
