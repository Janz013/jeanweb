/** "I've paid" with a screenshot: it is emailed to the official address as an attachment and not stored. */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { request, app, prisma, ADMIN, loginAs, newSchedule, bookingBody, captureEmails, flush } = require('./helpers');
const mailer = require('../src/config/mailer');

const OFFICIAL = 'office@e2e.example.com';
// A real PNG (the email logo) stands in for a payment screenshot.
const PNG = fs.readFileSync(path.join(__dirname, '..', 'assets', 'brand', 'logo-email.png'));

let admin;
let company;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
  company = await prisma.websiteSetting.findUnique({ where: { key: 'company' } });
  await prisma.websiteSetting.upsert({ where: { key: 'company' }, update: { value: { ...(company?.value ?? {}), email: OFFICIAL } }, create: { key: 'company', value: { email: OFFICIAL } } });
});
afterAll(async () => {
  await flush();
  if (company) await prisma.websiteSetting.update({ where: { key: 'company' }, data: { value: company.value } });
  else await prisma.websiteSetting.delete({ where: { key: 'company' } });
  await prisma.$disconnect();
});

const book = async () => {
  const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(await newSchedule(), 2, { travelers: undefined }));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data;
};
const claimWith = (ref, token, fields = {}, file = PNG, name = 'screenshot.png') => {
  const req = request(app).post(`/api/bookings/track/${ref}/payment-claim`).set('X-Booking-Token', token);
  for (const [k, v] of Object.entries(fields)) req.field(k, String(v));
  return file ? req.attach('proof', file, name) : req;
};

test('a screenshot goes to the official email as an attachment; nothing is stored', async () => {
  const { booking, guestAccessToken } = await book();
  const mail = captureEmails();
  try {
    // A screenshot alone is enough (no reference).
    const res = await claimWith(booking.referenceNo, guestAccessToken, { amount: 1000 });
    expect(res.status).toBe(200);
    expect(res.body.data.paymentClaim).toMatchObject({ reference: null, amount: '1000.00' });
    expect(res.body.data.paymentClaim.proofSentAt).toBeTruthy();
    const msg = mail.sent.find((m) => m.subject === `Payment to check: ${booking.referenceNo} (screenshot attached)`);
    expect(msg).toBeTruthy();
    expect(msg.to.split(', ')).toContain(OFFICIAL);
    expect(msg.attachments).toEqual([expect.objectContaining({ filename: `payment-${booking.referenceNo}.png`, contentType: 'image/png' })]);
    expect(msg.attachments[0].content.equals(PNG)).toBe(true);
    expect(msg.html).toContain('screenshot of the payment is attached');

    // Changing the details without a new screenshot keeps it, and sends no second attachment.
    mail.sent.length = 0;
    const again = await claimWith(booking.referenceNo, guestAccessToken, { reference: 'GC-555' }, null);
    expect(again.status).toBe(200);
    expect(again.body.data.paymentClaim).toMatchObject({ reference: 'GC-555' });
    expect(again.body.data.paymentClaim.proofSentAt).toBe(res.body.data.paymentClaim.proofSentAt);
    await flush();
    expect(mail.sent.some((m) => m.attachments?.length)).toBe(false);

    // Staff see that a screenshot was emailed; recording the payment clears the note.
    const detail = await admin.get(`/api/admin/bookings/${booking.id}`);
    expect(detail.body.data.paymentClaim.proofSentAt).toBeTruthy();
    await admin.post(`/api/admin/bookings/${booking.id}/payments`).send({ amount: '1000', method: 'GCASH', paymentDate: new Date().toISOString().slice(0, 10) });
    const b = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(b.paymentClaimedAt).toBeNull();
    expect(b.paymentClaimProofSentAt).toBeNull();
  } finally {
    mail.restore();
  }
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
});

test('if the email cannot be sent, the customer is asked to try again and nothing is saved', async () => {
  const { booking, guestAccessToken } = await book();
  const spy = jest.spyOn(mailer, 'sendMail').mockRejectedValue(new Error('mail server down'));
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const res = await claimWith(booking.referenceNo, guestAccessToken, { reference: 'W-9' });
    expect(res.status).toBe(502);
    expect(res.body.message).toMatch(/try again/);
    expect((await prisma.booking.findUnique({ where: { id: booking.id } })).paymentClaimedAt).toBeNull();
  } finally {
    spy.mockRestore();
    quiet.mockRestore();
  }
});
