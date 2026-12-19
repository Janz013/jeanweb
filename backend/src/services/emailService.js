/**
 * Transactional emails. Every public function is fire-and-forget: it never throws and never
 * blocks the request, so a mail outage can't break a reservation.
 */
const mailer = require('../config/mailer');
const env = require('../config/env');
const prisma = require('../config/prisma');
const { ymdOf } = require('../utils/dates');
const { wiseOption, wisePayUrl } = require('../utils/wiseLink');

const BRAND = { navy: '#0e3d5c', button: '#4d7c0f', sea: '#38bdf8' };
const FALLBACK_COMPANY = { name: 'Your Travel Agency', email: null, phone: null };

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const peso = (v) => `₱${Number(v ?? 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDate = (d) => {
  const ymd = typeof d === 'string' ? d : ymdOf(d);
  if (!ymd) return '';
  return new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-PH', { timeZone: 'UTC', weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' });
};

const STATUS_LABEL = {
  PENDING: 'Pending review',
  CONFIRMED: 'Confirmed',
  REJECTED: 'Not accepted',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
};

async function getCompany() {
  try {
    const rows = await prisma.websiteSetting.findMany({ where: { key: { in: ['company', 'branding', 'social'] } } });
    const v = (k) => rows.find((r) => r.key === k)?.value ?? {};
    return { ...FALLBACK_COMPANY, ...v('company'), logoUrl: v('branding').logoUrl ?? null, facebook: v('social').facebook ?? null };
  } catch {
    return FALLBACK_COMPANY;
  }
}

/** "07:00" → "7:00 AM". */
function formatTime(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? ''));
  if (!m) return '';
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

/** An image URL mail apps can load: only https (a localhost link would show as a broken image). */
function publicImageUrl(url) {
  if (!url) return null;
  if (/^https:\/\//.test(url)) return url;
  if (url.startsWith('/') && /^https:\/\//.test(env.CLIENT_URL)) return `${env.CLIENT_URL.replace(/\/$/, '')}${url}`;
  return null;
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function layout(company, title, bodyHtml, preheader = '') {
  const logo = publicImageUrl(company.logoUrl);
  const place = [company.city, company.country].filter(Boolean).join(', ') || company.address || '';
  const site = env.CLIENT_URL.replace(/\/$/, '');
  const contactLine = [company.phone, company.email].filter(Boolean).map(esc).join(' &nbsp;·&nbsp; ');
  const brand = logo
    ? `<img src="${esc(logo)}" alt="${esc(company.name)}" height="44" style="display:block;height:44px;width:auto;border:0">`
    : `<div style="font-size:20px;font-weight:700;color:${BRAND.navy};letter-spacing:-0.2px">${esc(company.shortName || company.name)}</div>
       ${place ? `<div style="font-size:13px;color:#64748b;margin-top:2px">Travel and Tours · ${esc(place)}</div>` : ''}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f4f6f8;font-family:${FONT};color:#1e293b;-webkit-font-smoothing:antialiased">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8"><tr><td align="center" style="padding:32px 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
      <tr><td style="padding:0 4px 16px">${brand}</td></tr>
      <tr><td style="background:#ffffff;border-radius:14px;border:1px solid #e2e8f0;border-top:4px solid ${BRAND.sea};padding:32px 32px 28px">
        <h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;font-weight:700;color:${BRAND.navy}">${esc(title)}</h1>
        <div style="font-size:15px;line-height:1.6;color:#334155">${bodyHtml}</div>
      </td></tr>
      <tr><td style="padding:24px 8px 8px;font-size:12px;line-height:1.6;color:#64748b;text-align:center">
        <strong style="color:#475569">${esc(company.name)}</strong><br>
        ${company.address ? `${esc(company.address)}<br>` : ''}
        ${contactLine ? `${contactLine}<br>` : ''}
        <a href="${esc(site)}" style="color:#0369a1;text-decoration:none">${esc(site.replace(/^https?:\/\//, ''))}</a>${company.facebook ? ` &nbsp;·&nbsp; <a href="${esc(company.facebook)}" style="color:#0369a1;text-decoration:none">Facebook</a>` : ''}
        <br><br>You received this email because of a reservation or message made with this email address on our website. Questions? Just reply to this email.
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

const button = (url, label) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px"><tr><td style="border-radius:8px;background:${BRAND.button}">
    <a href="${esc(url)}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px">${esc(label)}</a>
  </td></tr></table>`;

/** Small muted note under a button or at the end of an email. */
const note = (html) => `<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#64748b">${html}</p>`;

/** Numbered "what happens next" list. */
const steps = (items) =>
  `<h2 style="margin:28px 0 10px;font-size:16px;color:${BRAND.navy}">What happens next</h2>
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%">${items
    .map(
      (t, i) => `<tr><td valign="top" style="width:30px;padding:0 0 10px"><div style="width:22px;height:22px;border-radius:11px;background:#e0f2fe;color:#0369a1;font-size:12px;font-weight:700;text-align:center;line-height:22px">${i + 1}</div></td>
      <td style="padding:1px 0 10px;font-size:14px;line-height:1.5;color:#334155">${t}</td></tr>`
    )
    .join('')}</table>`;

/** "Pick-up at 7:30 AM" when staff set this reservation's time, otherwise "Pick-up from" the departure time. */
function pickupLine(b) {
  if (b.pickupTime) return `Pick-up at ${formatTime(b.pickupTime)}`;
  const t = formatTime(b.schedule?.departureTime);
  return t ? `Pick-up from ${t}` : '';
}

function bookingSummary(b) {
  const pickup = pickupLine(b);
  const rows = [
    ['Tour', `<strong>${esc(b.tourPackage?.title)}</strong>`],
    ['Date', `${esc(formatDate(b.travelDate))}${pickup ? `<br><span style="color:#64748b">${esc(pickup)}</span>` : ''}`],
    ['Travelers', esc(b.numTravelers)],
    ...(b.meetingPlace ? [['Meeting place', esc(b.meetingPlace)]] : []),
    ['Status', esc(STATUS_LABEL[b.status] ?? b.status)],
  ];
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:20px 0 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">
    <tr><td colspan="2" style="padding:14px 18px;border-bottom:1px solid #e2e8f0">
      <span style="font-size:12px;text-transform:uppercase;letter-spacing:0.6px;color:#64748b">Reference number</span><br>
      <span style="font-size:18px;font-weight:700;letter-spacing:0.5px;color:${BRAND.navy}">${esc(b.referenceNo)}</span>
    </td></tr>
    ${rows.map(([k, v]) => `<tr><td valign="top" style="padding:9px 18px;width:34%;font-size:13px;color:#64748b">${k}</td><td style="padding:9px 18px 9px 0;font-size:14px;color:#1e293b">${v}</td></tr>`).join('')}
    <tr><td style="padding:12px 18px;border-top:1px solid #e2e8f0;font-size:13px;color:#64748b">Total</td><td style="padding:12px 18px 12px 0;border-top:1px solid #e2e8f0;font-size:17px;font-weight:700;color:${BRAND.navy}">${esc(peso(b.totalAmount))}</td></tr>
  </table>`;
}

function dispatch(promise, label) {
  return promise.catch((err) => console.error(`[email] ${label} failed:`, err.message));
}

/** Plain-text copy of an email (mail apps and spam filters expect one next to the HTML). */
function toText(title, bodyHtml, company) {
  const text = bodyHtml
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, label) => `${label.replace(/<[^>]+>/g, '').trim()}: ${href.replace(/&amp;/g, '&')}`)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|tr|table)>/gi, '\n')
    .replace(/<\/td>/gi, '  ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8203;/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .split('\n')
    .map((l) => l.replace(/[ \t]{2,}/g, '  ').trim())
    .join('\n')
    .replace(/^(\d+)\n+(?=\S)/gm, '$1. ') // numbered steps: "1\n\ntext" → "1. text"
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const contact = [company.phone, company.email].filter(Boolean).join(' · ');
  return `${title}\n\n${text}\n\n--\n${company.name}${contact ? `\n${contact}` : ''}\n${env.CLIENT_URL}`;
}

async function send(to, subject, title, bodyHtml, { preheader = '' } = {}) {
  const company = await getCompany();
  const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
  if (!recipients.length) return null;
  return mailer.sendMail({
    to: recipients.join(', '),
    subject,
    html: layout(company, title, bodyHtml, preheader),
    text: toText(title, bodyHtml, company),
    // Replies go back to the sending account (MAIL_FROM), which is known to work.
  });
}

// ─────────────────────────────── Links ───────────────────────────────

const trackingUrl = (ref, token) => `${env.CLIENT_URL}/bookings/track/${encodeURIComponent(ref)}?t=${encodeURIComponent(token)}`;

// ─────────────────────────────── Emails ───────────────────────────────

/** To the customer right after a reservation is submitted. */
function bookingReceived(b, { guestToken } = {}) {
  const link = trackingUrl(b.referenceNo, guestToken);
  const body = `
    <p style="margin:0 0 12px">Hi ${esc(b.contactName)},</p>
    <p style="margin:0">Thank you for choosing us! We have received your reservation and your seats are on hold while our team reviews it.</p>
    ${bookingSummary(b)}
    ${steps([
      'Our team checks the details and emails you as soon as your reservation is <strong>confirmed</strong>.',
      'After confirmation, you pay us directly. You will find the payment options on your reservation page. Nothing is charged online.',
      `On the day of the tour, please be ready${b.meetingPlace ? ` at <strong>${esc(b.meetingPlace)}</strong>` : ''}${formatTime(b.schedule?.departureTime) ? ` from ${esc(formatTime(b.schedule.departureTime))}` : ''}.${b.meetingPlace ? '' : ' You can add your hotel or meeting place on your reservation page.'}`,
    ])}
    ${button(link, 'View your reservation')}
    ${note('This button is your private link to the reservation. Please keep this email and do not share the link.')}`;
  return dispatch(
    send(b.contactEmail, `Reservation received (${b.referenceNo})`, 'We received your reservation', body, { preheader: `${b.tourPackage?.title ?? 'Your tour'} on ${formatDate(b.travelDate)}. We will email you once it is confirmed.` }),
    'bookingReceived'
  );
}

/** A "Pay with Wise" button for a confirmed booking with a balance, when the agency set up a Wise link. */
async function wisePayBlock(b) {
  const balance = Number(b.totalAmount) - Number(b.amountPaid ?? 0);
  if (b.status !== 'CONFIRMED' || !(balance > 0)) return '';
  const row = await prisma.websiteSetting.findUnique({ where: { key: 'payment_instructions' } });
  const wise = wiseOption(row?.value);
  if (!wise) return '';
  const url = wisePayUrl(wise.paymentLink, { amount: balance, reference: b.referenceNo, prefillAmount: wise.prefillAmount !== false });
  return `
    <p style="margin-top:16px">You can pay the balance of <strong>${esc(peso(balance))}</strong> securely online through Wise, from any country. Your reference <strong>${esc(b.referenceNo)}</strong> is filled in for you. Other ways to pay are on your reservation page.</p>
    ${button(url, 'Pay with Wise')}`;
}

/** To the customer whenever the booking status changes. */
function bookingStatusChanged(b, { remarks } = {}) {
  const intro = {
    CONFIRMED: 'Good news! Your reservation is <strong>confirmed</strong>. Please settle your payment directly with us before the tour.',
    REJECTED: 'We are sorry, but we are unable to accept your reservation.',
    CANCELLED: 'Your reservation has been <strong>cancelled</strong>.',
    COMPLETED: 'Thank you for travelling with us! We hope you enjoyed the tour. We would love to hear your feedback.',
  }[b.status] ?? `Your reservation status is now ${esc(b.status)}.`;
  const link = `${env.CLIENT_URL}/bookings/track`;
  const compose = async () => `
    <p style="margin:0 0 12px">Hi ${esc(b.contactName)},</p>
    <p style="margin:0">${intro}</p>
    ${remarks ? `<p><strong>Note from our team:</strong> ${esc(remarks)}</p>` : ''}
    ${bookingSummary(b)}
    ${await wisePayBlock(b)}
    ${button(link, 'Check your reservation')}
    ${note('Open it with the private link from your first email, or enter your reference number and email on that page to get a new link.')}`;
  return dispatch(
    compose().then((body) => send(b.contactEmail, `Reservation ${STATUS_LABEL[b.status]?.toLowerCase() ?? 'updated'} (${b.referenceNo})`, `Reservation ${STATUS_LABEL[b.status]?.toLowerCase() ?? 'update'}`, body, { preheader: `${b.tourPackage?.title ?? 'Your tour'} on ${formatDate(b.travelDate)}` })),
    'bookingStatusChanged'
  );
}

/** Acknowledges a payment (or refund) recorded by staff. */
function paymentRecorded(b, p) {
  const isRefund = p.type === 'REFUND';
  const body = `
    <p>Hi ${esc(b.contactName)},</p>
    <p>We recorded a ${isRefund ? 'refund' : 'payment'} of <strong>${esc(peso(p.amount))}</strong> (${esc(p.method.replace('_', ' ').toLowerCase())}) for your reservation <strong>${esc(b.referenceNo)}</strong>.</p>
    <p>Total paid: ${esc(peso(b.amountPaid))} of ${esc(peso(b.totalAmount))}.</p>`;
  return dispatch(send(b.contactEmail, `${isRefund ? 'Refund' : 'Payment'} recorded (${b.referenceNo})`, isRefund ? 'Refund recorded' : 'Payment received', body), 'paymentRecorded');
}

/** "Find my reservation": new private link for a guest booking. */
function guestTrackingLink(b, token) {
  const body = `
    <p>Hi ${esc(b.contactName)},</p>
    <p>Here is your new private link to view reservation <strong>${esc(b.referenceNo)}</strong>. Earlier links no longer work.</p>
    ${button(trackingUrl(b.referenceNo, token), 'View your reservation')}
    ${note('If you did not ask for this, you can ignore this email.')}`;
  return dispatch(send(b.contactEmail, `Your reservation link (${b.referenceNo})`, 'Your reservation link', body), 'guestTrackingLink');
}

const tripUrl = (ref, token) => `${env.CLIENT_URL}/trips/${encodeURIComponent(ref)}?t=${encodeURIComponent(token)}`;
const tripTotal = (t) => t.bookings.reduce((sum, b) => sum + Number(b.totalAmount), 0);

/** To the customer after several tours were reserved together: one email for the whole trip. */
function tripReceived(t, { guestToken } = {}) {
  const body = `
    <p>Hi ${esc(t.contactName)},</p>
    <p>Thank you! We received your trip <strong>${esc(t.referenceNo)}</strong> with ${t.bookings.length} tour reservation(s). Our team reviews each one and emails you once it is confirmed.</p>
    ${t.bookings.map((b) => `<div style="margin-top:12px">${bookingSummary(b)}</div>`).join('')}
    <p style="margin:18px 0 0;font-size:16px"><strong>Estimated total: ${esc(peso(tripTotal(t)))}</strong></p>
    ${steps(['Our team reviews each tour and emails you as each one is <strong>confirmed</strong>.', 'After confirmation, you pay us directly. Nothing is charged online.'])}
    ${button(tripUrl(t.referenceNo, guestToken), 'View your trip')}
    ${note('This button is your private link to every reservation in this trip. Please keep this email and do not share the link.')}`;
  return dispatch(send(t.contactEmail, `Trip received (${t.referenceNo})`, 'Trip received', body), 'tripReceived');
}

/** New private link for a whole trip ("Find my reservation" with a trip reference). */
function tripLink(t, token) {
  const body = `
    <p>Hi ${esc(t.contactName)},</p>
    <p>Here is your new private link to view trip <strong>${esc(t.referenceNo)}</strong>. Earlier links no longer work.</p>
    ${button(tripUrl(t.referenceNo, token), 'View your trip')}
    ${note('If you did not ask for this, you can ignore this email.')}`;
  return dispatch(send(t.contactEmail, `Your trip link (${t.referenceNo})`, 'Your trip link', body), 'tripLink');
}

/** To the agency: a new reservation needs review. */
function adminNewBooking(b) {
  if (!env.ADMIN_NOTIFY_EMAILS.length) return Promise.resolve();
  const body = `
    <p>A new reservation was submitted and is waiting for review.</p>
    ${bookingSummary(b)}
    <p>Contact: ${esc(b.contactName)} · ${esc(b.contactEmail)} · ${esc(b.contactPhone)}</p>
    ${b.specialRequests ? `<p>Special requests: ${esc(b.specialRequests)}</p>` : ''}
    ${button(`${env.CLIENT_URL}/admin/reservations/${b.id}`, 'Review reservation')}`;
  return dispatch(send(env.ADMIN_NOTIFY_EMAILS, `New reservation ${b.referenceNo}`, 'New reservation', body), 'adminNewBooking');
}

/** To the agency: a new contact-form inquiry. */
function adminNewInquiry(i) {
  if (!env.ADMIN_NOTIFY_EMAILS.length) return Promise.resolve();
  const body = `
    <p><strong>${esc(i.name)}</strong> (${esc(i.email)}${i.phone ? `, ${esc(i.phone)}` : ''}) sent a message:</p>
    <p><strong>${esc(i.subject)}</strong></p>
    <p style="white-space:pre-line">${esc(i.message)}</p>
    ${button(`${env.CLIENT_URL}/admin/inquiries/${i.id}`, 'Open inquiry')}`;
  return dispatch(send(env.ADMIN_NOTIFY_EMAILS, `New inquiry: ${i.subject}`, 'New inquiry', body), 'adminNewInquiry');
}

/** Staff reply to an inquiry. */
function inquiryResponse(i) {
  const body = `
    <p>Hi ${esc(i.name)},</p>
    <p style="white-space:pre-line">${esc(i.response)}</p>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0">
    <p style="font-size:12px;color:#64748b">Your message: <strong>${esc(i.subject)}</strong><br><span style="white-space:pre-line">${esc(i.message)}</span></p>`;
  return dispatch(send(i.email, `Re: ${i.subject}`, 'Reply to your inquiry', body), 'inquiryResponse');
}

const trackPage = () => `${env.CLIENT_URL}/bookings/track`;
const openNote = () => note('Open it with the private link from your first email, or enter your reference number and email on that page to get a new link.');

/** The day before the tour. */
function tripReminder(b) {
  const pickup = pickupLine(b);
  const body = `
    <p style="margin:0 0 12px">Hi ${esc(b.contactName)},</p>
    <p style="margin:0">Your tour is <strong>tomorrow</strong>! Here are your details.</p>
    ${bookingSummary(b)}
    ${steps([
      `${pickup ? `<strong>${esc(pickup)}</strong>` : 'Be ready early'}${b.meetingPlace ? ` at <strong>${esc(b.meetingPlace)}</strong>` : b.tourPackage?.meetingPoint ? ` at <strong>${esc(b.tourPackage.meetingPoint)}</strong>` : ''}. Please be ready 10 minutes early.`,
      'Bring a valid ID, cash for personal expenses, sunscreen and water.',
      Number(b.totalAmount) - Number(b.amountPaid ?? 0) > 0 ? `Please settle your remaining balance of <strong>${esc(peso(Number(b.totalAmount) - Number(b.amountPaid ?? 0)))}</strong> before the tour.` : 'Your reservation is fully paid. Enjoy!',
    ])}
    ${button(trackPage(), 'View your reservation')}
    ${openNote()}`;
  return dispatch(send(b.contactEmail, `Your tour is tomorrow (${b.referenceNo})`, 'See you tomorrow!', body, { preheader: `${b.tourPackage?.title ?? 'Your tour'}: ${pickupLine(b) || 'tomorrow'}` }), 'tripReminder');
}

/** A few days before the tour, while a balance is unpaid. */
function paymentReminder(b) {
  const balance = Number(b.totalAmount) - Number(b.amountPaid ?? 0);
  const compose = async () => `
    <p style="margin:0 0 12px">Hi ${esc(b.contactName)},</p>
    <p style="margin:0">Your tour on <strong>${esc(formatDate(b.travelDate))}</strong> is coming up. A balance of <strong>${esc(peso(balance))}</strong> is still open on your reservation.</p>
    ${bookingSummary(b)}
    ${await wisePayBlock(b)}
    <p style="margin-top:16px">Already paid? Tap <strong>I’ve paid</strong> on your reservation page and enter your payment reference, so our team can match it quickly.</p>
    ${button(trackPage(), 'View your reservation')}
    ${openNote()}`;
  return dispatch(compose().then((body) => send(b.contactEmail, `Payment reminder (${b.referenceNo})`, 'A friendly payment reminder', body, { preheader: `${peso(balance)} still open for ${b.tourPackage?.title ?? 'your tour'}` })), 'paymentReminder');
}

/** Staff kept the reservation after a cancellation request. */
function cancelRequestDeclined(b, { remarks } = {}) {
  const body = `
    <p style="margin:0 0 12px">Hi ${esc(b.contactName)},</p>
    <p style="margin:0">We looked at your request to cancel reservation <strong>${esc(b.referenceNo)}</strong>. Your reservation stays <strong>active</strong>.</p>
    ${remarks ? `<p><strong>Note from our team:</strong> ${esc(remarks)}</p>` : ''}
    ${bookingSummary(b)}
    <p style="margin-top:16px">If you have questions, just reply to this email.</p>`;
  return dispatch(send(b.contactEmail, `About your cancellation request (${b.referenceNo})`, 'Your cancellation request', body), 'cancelRequestDeclined');
}

/** To the agency: a customer says they paid. */
function adminPaymentClaim(b) {
  if (!env.ADMIN_NOTIFY_EMAILS.length) return Promise.resolve();
  const body = `
    <p><strong>${esc(b.contactName)}</strong> says they paid for reservation <strong>${esc(b.referenceNo)}</strong>.</p>
    <p>Reference: <strong>${esc(b.paymentClaimReference)}</strong>${b.paymentClaimAmount != null ? `<br>Amount: <strong>${esc(peso(b.paymentClaimAmount))}</strong>` : ''}${b.paymentClaimNote ? `<br>Note: ${esc(b.paymentClaimNote)}` : ''}</p>
    <p>Please check your Wise, GCash or bank account, then record the payment.</p>
    ${button(`${env.CLIENT_URL}/admin/reservations/${b.id}`, 'Open reservation')}`;
  return dispatch(send(env.ADMIN_NOTIFY_EMAILS, `Payment to check: ${b.referenceNo}`, 'Customer says they paid', body), 'adminPaymentClaim');
}

function passwordReset(u, token) {
  const url = `${env.CLIENT_URL}/reset-password?token=${encodeURIComponent(token)}`;
  const body = `
    <p>Hi ${esc(u.firstName)},</p>
    <p>We received a request to reset your password. This link expires in ${env.PASSWORD_RESET_TOKEN_TTL_MINUTES} minutes.</p>
    ${button(url, 'Reset password')}
    ${note('If you did not request this, you can ignore this email. Your password stays the same.')}`;
  return dispatch(send(u.email, 'Reset your password', 'Reset your password', body), 'passwordReset');
}

module.exports = {
  bookingReceived,
  bookingStatusChanged,
  paymentRecorded,
  guestTrackingLink,
  tripReceived,
  tripLink,
  adminNewBooking,
  adminNewInquiry,
  inquiryResponse,
  passwordReset,
  tripReminder,
  paymentReminder,
  cancelRequestDeclined,
  adminPaymentClaim,
  // exported for tests
  _internals: { esc, trackingUrl },
};
