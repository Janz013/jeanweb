/**
 * Transactional emails. Every public function is fire-and-forget: it never throws and never
 * blocks the request, so a mail outage can't break a reservation.
 */
const { AGENCY_NAME } = require('../config/brand');
const mailer = require('../config/mailer');
const env = require('../config/env');
const prisma = require('../config/prisma');
const { ymdOf } = require('../utils/dates');
const { depositOf, depositDue } = require('../utils/deposit');

const BRAND = { navy: '#0e3d5c', sea: '#38bdf8' };
const FALLBACK_COMPANY = { name: AGENCY_NAME, email: null, phone: null };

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
  ACCEPTED: 'Accepted',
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

/** The transparent logo for emails, served by the website (frontend/public/brand). */
const EMAIL_LOGO = '/brand/logo-email.png';

/** An image URL mail apps can load: only https (a localhost link would show as a broken image). */
function publicImageUrl(url) {
  if (!url) return null;
  if (/^https:\/\//.test(url)) return url;
  if (url.startsWith('/') && /^https:\/\//.test(env.CLIENT_URL)) return `${env.CLIENT_URL.replace(/\/$/, '')}${url}`;
  return null;
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const PAGE_BG = '#e6f4fb';

/**
 * The frame every email shares: the logo centred on a light sea-blue page, a white card with the title,
 * an optional "Questions?" strip (customer emails), and the agency's details underneath.
 */
function layout(company, title, bodyHtml, { preheader = '', help = true } = {}) {
  // The bundled logos (/brand/…) have a white background; emails use the transparent version on the blue page.
  // The logo loads from the website, so Gmail never lists it as an attachment (it did in threads of similar
  // emails). Only without a public https address (local testing) does it travel inside the email instead.
  const builtIn = !company.logoUrl || company.logoUrl.startsWith('/brand/');
  const logo = (builtIn ? publicImageUrl(EMAIL_LOGO) : publicImageUrl(company.logoUrl) ?? publicImageUrl(EMAIL_LOGO)) ?? `cid:${mailer.LOGO_CID}`;
  const site = env.CLIENT_URL.replace(/\/$/, '');
  const contactLine = [company.phone, company.email].filter(Boolean).map(esc).join(' &nbsp;·&nbsp; ');
  const brand = logo
    ? `<img src="${esc(logo)}" alt="${esc(company.name)}" height="64" style="display:block;margin:0 auto;height:64px;width:auto;border:0">`
    : `<div style="font-size:24px;font-weight:800;color:${BRAND.navy};letter-spacing:-0.3px">${esc(company.shortName || company.name)}</div>`;
  const helpStrip = help
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px;background:#eef7fc;border-radius:10px">
        <tr><td style="padding:14px 18px;font-size:14px;color:#334155">Questions about your trip?</td>
        <td align="right" style="padding:14px 18px;font-size:14px;font-weight:700;white-space:nowrap"><a href="${esc(site)}/contact" style="color:#0369a1;text-decoration:none">Message us</a></td></tr>
      </table>`
    : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${PAGE_BG};font-family:${FONT};color:#1e293b;-webkit-font-smoothing:antialiased">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE_BG}"><tr><td align="center" style="padding:36px 12px 28px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
      <tr><td align="center" style="padding:0 0 26px">${brand}</td></tr>
      <tr><td style="background:#ffffff;border-radius:12px;padding:34px 32px 30px">
        <h1 style="margin:0 0 22px;font-size:22px;line-height:1.3;font-weight:700;color:${BRAND.navy};text-align:center">${esc(title)}</h1>
        <div style="font-size:15px;line-height:1.6;color:#334155">${bodyHtml}</div>
        ${helpStrip}
      </td></tr>
      <tr><td style="padding:28px 12px 6px;font-size:12px;line-height:1.7;color:#64748b;text-align:center">
        <strong style="color:${BRAND.navy}">${esc(company.name)}</strong><br>
        ${company.address ? `${esc(company.address)}<br>` : ''}
        ${contactLine ? `${contactLine}<br>` : ''}
        <a href="${esc(site)}" style="color:#0369a1;text-decoration:none">${esc(site.replace(/^https?:\/\//, ''))}</a>${company.facebook ? ` &nbsp;·&nbsp; <a href="${esc(company.facebook)}" style="color:#0369a1;text-decoration:none">Facebook</a>` : ''}
        <br><br><span style="color:#94a3b8">You received this email because of a reservation or message made with this email address on our website. You can reply to this email.<br>© ${new Date().getFullYear()} ${esc(company.name)}</span>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

/** A centred, rounded navy button. */
const button = (url, label) =>
  `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:26px auto 8px"><tr><td align="center" style="border-radius:999px;background:${BRAND.navy}">
    <a href="${esc(url)}" style="display:inline-block;padding:13px 30px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px">${esc(label)}</a>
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

const isVan = (b) => b.tourPackage?.kind === 'VAN';
/** "Private tour (just your group)", "Shared van (with other passengers)"… */
function typeLabel(b, { long = true } = {}) {
  if (b.vehicleName) return `${isVan(b) ? 'Private van transfer' : 'Private tour'} · ${esc(b.vehicleName)}${long ? ' (the whole vehicle for your group)' : ''}`;
  if (isVan(b)) return b.tourType === 'PRIVATE' ? (long ? 'Private van (the whole van for your group)' : 'Private van') : long ? 'Shared van (with other passengers)' : 'Shared van';
  return b.tourType === 'PRIVATE' ? (long ? 'Private tour (just your group)' : 'Private tour') : long ? 'Joiners (shared with other travelers)' : 'Joiners';
}

function bookingSummary(b) {
  const pickup = pickupLine(b);
  const rows = [
    [isVan(b) ? 'Van transfer' : 'Tour', `<strong>${esc(b.tourPackage?.title)}</strong><br><span style="color:#64748b">${typeLabel(b)}</span>`],
    ['Date', `${esc(formatDate(b.travelDate))}${pickup ? `<br><span style="color:#64748b">${esc(pickup)}</span>` : ''}`],
    [isVan(b) ? 'Passengers' : 'Travelers', esc(b.numTravelers)],
    ...(b.meetingPlace ? [['Pick-up location', esc(b.meetingPlace)]] : []),
    ['Status', esc(STATUS_LABEL[b.status] ?? b.status)],
    ...(b.partnerAgency ? [['Booked through', esc(b.partnerAgency)]] : []),
  ];
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:20px 0 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">
    <tr><td colspan="2" style="padding:14px 18px;border-bottom:1px solid #e2e8f0">
      <span style="font-size:12px;text-transform:uppercase;letter-spacing:0.6px;color:#64748b">Reference number</span><br>
      <span style="font-size:18px;font-weight:700;letter-spacing:0.5px;color:${BRAND.navy}">${esc(b.referenceNo)}</span>
    </td></tr>
    ${rows.map(([k, v]) => `<tr><td valign="top" style="padding:9px 18px;width:34%;font-size:13px;color:#64748b">${k}</td><td style="padding:9px 18px 9px 0;font-size:14px;color:#1e293b">${v}</td></tr>`).join('')}
    ${b.partnerAgency ? '' : `<tr><td style="padding:12px 18px;border-top:1px solid #e2e8f0;font-size:13px;color:#64748b">Total</td><td style="padding:12px 18px 12px 0;border-top:1px solid #e2e8f0;font-size:17px;font-weight:700;color:${BRAND.navy}">${esc(peso(b.totalAmount))}</td></tr>`}
  </table>`;
}

function dispatch(promise, label) {
  // Resolves (never rejects) so a mail problem can't break the request; callers that care check `.failed`.
  return promise.catch((err) => {
    console.error(`[email] ${label} failed:`, err.message);
    return { failed: true, error: err.message };
  });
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

async function send(to, subject, title, bodyHtml, { preheader = '', help = true } = {}) {
  const company = await getCompany();
  const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
  if (!recipients.length) return null;
  return mailer.sendMail({
    to: recipients.join(', '),
    subject,
    html: layout(company, title, bodyHtml, { preheader, help }),
    text: toText(title, bodyHtml, company),
    // Replies go back to the sending account (MAIL_FROM), which is known to work.
  });
}

// ─────────────────────────────── Links ───────────────────────────────

/** The group's shared review link for a completed tour (one review per traveler). */
const reviewUrl = (key) => `${env.CLIENT_URL}/review/${encodeURIComponent(key)}`;

/**
 * Review buttons after a tour: one per tour, with the shared link the lead traveler can forward to the
 * group so that every traveler, not only the lead, can review.
 */
function reviewBlock(reviews) {
  const many = reviews.length > 1;
  const buttons = reviews.map((r) => button(reviewUrl(r.key), many ? `Review ${r.title ?? 'this tour'}` : 'Leave a review')).join('');
  const group = reviews.some((r) => r.travelers > 1)
    ? note(`Travelled as a group? Please share ${many ? 'these links' : 'this link'} with everyone who joined, for example in your group chat: each traveler can leave their own review. ${many ? 'Each link' : 'The link'} only opens the review form, not your reservation.`)
    : '';
  return `${buttons}${group}`;
}

const trackingUrl = (ref, token) => `${env.CLIENT_URL}/bookings/track/${encodeURIComponent(ref)}?t=${encodeURIComponent(token)}`;

// ─────────────────────────────── Emails ───────────────────────────────

/** To the customer right after a reservation is submitted. */
function bookingReceived(b, { guestToken } = {}) {
  const link = trackingUrl(b.referenceNo, guestToken);
  const body = `
    <p style="margin:0 0 12px">Hi ${esc(b.contactName)},</p>
    <p style="margin:0">Thank you for choosing us! We have received your reservation, and our team is reviewing it now.</p>
    ${bookingSummary(b)}
    ${steps([
      'Our team checks your date and emails you as soon as your reservation is <strong>accepted</strong>.',
      `Then you pay a <strong>50% deposit (${esc(peso(depositOf(b.totalAmount)))})</strong> to confirm it. The payment options are on your reservation page. Nothing is charged on this website.`,
      'The other half is paid in person on the tour day.',
      `On the day of the tour, please be ready${b.meetingPlace ? ` at <strong>${esc(b.meetingPlace)}</strong>` : ''}${formatTime(b.schedule?.departureTime) ? ` from ${esc(formatTime(b.schedule.departureTime))}` : ''}.${b.meetingPlace ? '' : ' You can add your hotel or pick-up location on your reservation page.'}`,
    ])}
    ${button(link, 'View your reservation')}
    ${note('This button is your private link to the reservation. Please keep this email and do not share the link.')}`;
  return dispatch(
    send(b.contactEmail, `Reservation received (${b.referenceNo})`, 'We received your reservation', body, { preheader: `${b.tourPackage?.title ?? 'Your tour'} on ${formatDate(b.travelDate)}. We will email you once it is confirmed.` }),
    'bookingReceived'
  );
}

/** The half not paid as deposit: paid in person on the tour day. */
const inPersonLine = (balance) =>
  balance > 0 ? `<p style="margin-top:16px">Remaining balance: <strong>${esc(peso(balance))}</strong>, to be paid in person on the tour day.</p>` : '';

/**
 * What to pay now. Accepted (still pending): the 50% deposit, with the agency's GCash / bank details
 * and QR codes and a "Pay with Wise" button when a Wise link is set up. Confirmed: the rest is paid in
 * person on the tour day.
 */
async function payBlock(b) {
  if (b.partnerAgency) return '';
  if (b.status === 'CONFIRMED') return inPersonLine(Number(b.totalAmount) - Number(b.amountPaid ?? 0));
  if (b.status !== 'PENDING' || !b.acceptedAt) return '';
  return depositBlock(b.referenceNo, Number(depositDue(b)));
}

/** The deposit still to pay. How to pay (GCash, bank, Wise…) is on the reservation page, not in emails. */
async function depositBlock(referenceNo, due) {
  if (!(due > 0)) return '';
  return `<p style="margin-top:16px">50% deposit to pay now: <strong>${esc(peso(due))}</strong>. Open your reservation below to see how to pay. Please write your reference <strong>${esc(referenceNo)}</strong> in the payment message, then tap <strong>I’ve paid</strong> on your reservation page.</p>`;
}

/** Button to the reservation: straight in with a fresh private link, else the "find my reservation" page. */
function reservationButton(link, { referenceNo, tripRef = null, label }) {
  if (!link?.token) return `${button(`${env.CLIENT_URL}/bookings/track`, label)}${note('Open it with the private link from your first email, or enter your reference number and email on that page to get a new link.')}`;
  const url = link.tripRef || tripRef ? tripUrl(link.tripRef || tripRef, link.token) : trackingUrl(referenceNo, link.token);
  return `${button(url, label)}${note('This button is your private link to your reservation. Please do not share it. Links in earlier emails no longer work.')}`;
}

/** To the customer whenever the booking status changes. */
function bookingStatusChanged(b, { remarks, accepted = false, link = null, reviews = null } = {}) {
  const key = accepted ? 'ACCEPTED' : b.status;
  const intro = {
    ACCEPTED: 'Good news! Your date is available and we have <strong>accepted</strong> your reservation. To confirm it, please pay the <strong>50% deposit</strong> shown below. The other half is paid in person on the tour day.',
    CONFIRMED: 'Good news! We received your deposit and your reservation is <strong>confirmed</strong>.',
    REJECTED: 'We are sorry, but we are unable to accept your reservation.',
    CANCELLED: 'Your reservation has been <strong>cancelled</strong>.',
    COMPLETED: 'Thank you for travelling with us! We hope you enjoyed the tour. We would love to hear your feedback.',
  }[key] ?? `Your reservation status is now ${esc(b.status)}.`;
  const compose = async () => `
    <p style="margin:0 0 12px">Hi ${esc(b.contactName)},</p>
    <p style="margin:0">${intro}</p>
    ${remarks ? `<p><strong>Note from our team:</strong> ${esc(remarks)}</p>` : ''}
    ${bookingSummary(b)}
    ${await payBlock(b)}
    ${key === 'COMPLETED' && reviews?.length ? reviewBlock(reviews) : reservationButton(link, { referenceNo: b.referenceNo, label: key === 'ACCEPTED' ? 'View your reservation and pay' : 'Check your reservation' })}`;
  return dispatch(
    compose().then((body) => send(b.contactEmail, `Reservation ${STATUS_LABEL[key]?.toLowerCase() ?? 'updated'} (${b.referenceNo})`, `Reservation ${STATUS_LABEL[key]?.toLowerCase() ?? 'update'}`, body, { preheader: `${b.tourPackage?.title ?? 'Your tour'} on ${formatDate(b.travelDate)}` })),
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

/** Reference box for a whole cart reservation, with its tours listed under it. */
function tripSummary(t, bookings = t.bookings) {
  const lines = bookings
    .map((b) => {
      const pickup = pickupLine(b);
      return `<tr><td valign="top" style="padding:10px 18px;border-top:1px solid #e2e8f0;font-size:14px;color:#1e293b">
        <strong>${esc(b.tourPackage?.title)}</strong> <span style="color:#64748b;font-size:12px">${esc(b.referenceNo)}</span><br>
        <span style="color:#64748b">${esc(formatDate(b.travelDate))}${pickup ? ` · ${esc(pickup)}` : ''} · ${esc(b.numTravelers)} ${isVan(b) ? 'passenger(s)' : 'traveler(s)'} · ${typeLabel(b, { long: false })}</span><br>
        <span style="color:#64748b">${esc(STATUS_LABEL[b.status] ?? b.status)}</span>
      </td><td valign="top" align="right" style="padding:10px 18px 10px 0;border-top:1px solid #e2e8f0;font-size:14px;color:#1e293b;white-space:nowrap">${esc(peso(b.totalAmount))}</td></tr>`;
    })
    .join('');
  const total = bookings.reduce((sum, b) => sum + Number(b.totalAmount), 0);
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:20px 0 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">
    <tr><td colspan="2" style="padding:14px 18px">
      <span style="font-size:12px;text-transform:uppercase;letter-spacing:0.6px;color:#64748b">Reference number</span><br>
      <span style="font-size:18px;font-weight:700;letter-spacing:0.5px;color:${BRAND.navy}">${esc(t.referenceNo)}</span>
    </td></tr>
    ${lines}
    <tr><td style="padding:12px 18px;border-top:1px solid #e2e8f0;font-size:13px;color:#64748b">Total</td><td align="right" style="padding:12px 18px 12px 0;border-top:1px solid #e2e8f0;font-size:17px;font-weight:700;color:${BRAND.navy};white-space:nowrap">${esc(peso(total))}</td></tr>
  </table>`;
}

/** To the customer after several tours were reserved together from the cart: one reservation, one email. */
function tripReceived(t, { guestToken } = {}) {
  const body = `
    <p>Hi ${esc(t.contactName)},</p>
    <p>Thank you! We received your reservation <strong>${esc(t.referenceNo)}</strong> for ${t.bookings.length} tours. Our team reviews it and emails you once it is confirmed.</p>
    ${tripSummary(t)}
    ${steps([
      'Our team checks your dates and emails you once your reservation is <strong>accepted</strong>.',
      `Then you pay a <strong>50% deposit (${esc(peso(t.bookings.reduce((sum, b) => sum + Number(depositOf(b.totalAmount)), 0)))})</strong> to confirm it. Nothing is charged on this website.`,
      'The other half is paid in person on the tour day.',
    ])}
    ${button(tripUrl(t.referenceNo, guestToken), 'View your reservation')}
    ${note('This button is your private link to your reservation. Please keep this email and do not share the link.')}`;
  return dispatch(send(t.contactEmail, `Reservation received (${t.referenceNo})`, 'Reservation received', body, { preheader: `${t.bookings.length} tours · ${peso(tripTotal(t))}` }), 'tripReceived');
}

/**
 * To the customer when staff confirm, reject, cancel or complete a whole cart reservation.
 * `changed` are the tours that moved (the others keep their own status and are listed too).
 */
function tripStatusChanged(t, { status, remarks, changed, link = null }) {
  const reviews = status === 'COMPLETED' ? changed.filter((b) => b.reviewKey).map((b) => ({ title: b.tourPackage?.title, key: b.reviewKey, travelers: b.numTravelers })) : [];
  const intro = {
    ACCEPTED: 'Good news! Your dates are available and we have <strong>accepted</strong> your reservation. To confirm it, please pay the <strong>50% deposit</strong> shown below. The other half is paid in person on the tour day.',
    CONFIRMED: 'Good news! We received your deposit and your reservation is <strong>confirmed</strong>.',
    REJECTED: 'We are sorry, but we are unable to accept your reservation.',
    CANCELLED: 'Your reservation has been <strong>cancelled</strong>.',
    COMPLETED: 'Thank you for travelling with us! We hope you enjoyed it. We would love to hear your feedback.',
  }[status];
  const some = changed.length < t.bookings.length ? `<p style="margin:12px 0 0">This applies to: ${changed.map((b) => `<strong>${esc(b.tourPackage?.title)}</strong>`).join(', ')}.</p>` : '';
  const balance = t.bookings.filter((b) => b.status === 'CONFIRMED').reduce((sum, b) => sum + Math.max(0, Number(b.totalAmount) - Number(b.amountPaid ?? 0)), 0);
  const deposit = t.bookings.filter((b) => b.status === 'PENDING' && b.acceptedAt).reduce((sum, b) => sum + Number(depositDue(b)), 0);
  const compose = async () => `
    <p style="margin:0 0 12px">Hi ${esc(t.contactName)},</p>
    <p style="margin:0">${intro}</p>
    ${some}
    ${remarks ? `<p><strong>Note from our team:</strong> ${esc(remarks)}</p>` : ''}
    ${tripSummary(t)}
    ${status === 'CONFIRMED' ? inPersonLine(balance) : status === 'ACCEPTED' ? await depositBlock(t.referenceNo, deposit) : ''}
    ${reviews.length ? reviewBlock(reviews) : reservationButton(link, { referenceNo: t.referenceNo, tripRef: t.referenceNo, label: status === 'ACCEPTED' ? 'View your reservation and pay' : 'Check your reservation' })}`;
  const word = STATUS_LABEL[status]?.toLowerCase() ?? 'updated';
  return dispatch(compose().then((body) => send(t.contactEmail, `Reservation ${word} (${t.referenceNo})`, `Reservation ${word}`, body)), 'tripStatusChanged');
}

/** One payment received for a whole cart reservation (staff split it over its tours). */
function tripPaymentRecorded(t, { amount, method }) {
  const active = t.bookings.filter((b) => !['REJECTED', 'CANCELLED'].includes(b.status));
  const total = active.reduce((sum, b) => sum + Number(b.totalAmount), 0);
  const paid = t.bookings.reduce((sum, b) => sum + Number(b.amountPaid ?? 0), 0);
  const body = `
    <p>Hi ${esc(t.contactName)},</p>
    <p>We recorded a payment of <strong>${esc(peso(amount))}</strong> (${esc(method.replace('_', ' ').toLowerCase())}) for your reservation <strong>${esc(t.referenceNo)}</strong>.</p>
    <p>Total paid: ${esc(peso(paid))} of ${esc(peso(total))}.</p>`;
  return dispatch(send(t.contactEmail, `Payment recorded (${t.referenceNo})`, 'Payment received', body), 'tripPaymentRecorded');
}

/** New private link for a whole trip ("Find my reservation" with a trip reference). */
function tripLink(t, token) {
  const body = `
    <p>Hi ${esc(t.contactName)},</p>
    <p>Here is your new private link to view reservation <strong>${esc(t.referenceNo)}</strong>. Earlier links no longer work.</p>
    ${button(tripUrl(t.referenceNo, token), 'View your reservation')}
    ${note('If you did not ask for this, you can ignore this email.')}`;
  return dispatch(send(t.contactEmail, `Your reservation link (${t.referenceNo})`, 'Your reservation link', body), 'tripLink');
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
  return dispatch(send(env.ADMIN_NOTIFY_EMAILS, `New reservation ${b.referenceNo}`, 'New reservation', body, { help: false }), 'adminNewBooking');
}

/** To the agency: a new cart reservation (several tours, one reference) needs review. */
function adminNewTrip(t) {
  if (!env.ADMIN_NOTIFY_EMAILS.length) return Promise.resolve();
  const first = t.bookings[0] ?? {};
  const body = `
    <p>A new reservation with ${t.bookings.length} tours was submitted and is waiting for review.</p>
    ${tripSummary(t)}
    <p>Contact: ${esc(t.contactName)} · ${esc(t.contactEmail)} · ${esc(t.contactPhone)}</p>
    ${first.specialRequests ? `<p>Special requests: ${esc(first.specialRequests)}</p>` : ''}
    ${button(`${env.CLIENT_URL}/admin/trips/${t.id}`, 'Review reservation')}`;
  return dispatch(send(env.ADMIN_NOTIFY_EMAILS, `New reservation ${t.referenceNo} (${t.bookings.length} tours)`, 'New reservation', body, { help: false }), 'adminNewTrip');
}

/** To the agency: a new contact-form inquiry. */
function adminNewInquiry(i) {
  if (!env.ADMIN_NOTIFY_EMAILS.length) return Promise.resolve();
  const body = `
    <p><strong>${esc(i.name)}</strong> (${esc(i.email)}${i.phone ? `, ${esc(i.phone)}` : ''}) sent a message:</p>
    <p><strong>${esc(i.subject)}</strong></p>
    <p style="white-space:pre-line">${esc(i.message)}</p>
    ${button(`${env.CLIENT_URL}/admin/inquiries/${i.id}`, 'Open inquiry')}`;
  return dispatch(send(env.ADMIN_NOTIFY_EMAILS, `New inquiry: ${i.subject}`, 'New inquiry', body, { help: false }), 'adminNewInquiry');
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
      Number(b.totalAmount) - Number(b.amountPaid ?? 0) > 0 ? `Please bring your remaining balance of <strong>${esc(peso(Number(b.totalAmount) - Number(b.amountPaid ?? 0)))}</strong>: it is paid in person on the tour day.` : 'Your reservation is fully paid. Enjoy!',
    ])}
    ${button(trackPage(), 'View your reservation')}
    ${openNote()}`;
  return dispatch(send(b.contactEmail, `Your tour is tomorrow (${b.referenceNo})`, 'See you tomorrow!', body, { preheader: `${b.tourPackage?.title ?? 'Your tour'}: ${pickupLine(b) || 'tomorrow'}` }), 'tripReminder');
}

/** A few days before the tour, while an accepted reservation still waits for its 50% deposit. */
function paymentReminder(b) {
  const balance = Number(depositDue(b));
  const compose = async () => `
    <p style="margin:0 0 12px">Hi ${esc(b.contactName)},</p>
    <p style="margin:0">Your tour on <strong>${esc(formatDate(b.travelDate))}</strong> is coming up. Your reservation is confirmed once we receive the <strong>50% deposit of ${esc(peso(balance))}</strong>.</p>
    ${bookingSummary(b)}
    ${await payBlock(b)}
    <p style="margin-top:16px">Already paid? Tap <strong>I’ve paid</strong> on your reservation page and enter your payment reference, so our team can match it quickly.</p>
    ${button(trackPage(), 'View your reservation')}
    ${openNote()}`;
  return dispatch(compose().then((body) => send(b.contactEmail, `Payment reminder (${b.referenceNo})`, 'A friendly payment reminder', body, { preheader: `${peso(balance)} deposit to confirm ${b.tourPackage?.title ?? 'your tour'}` })), 'paymentReminder');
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
    <p>Reference: <strong>${b.paymentClaimReference ? esc(b.paymentClaimReference) : 'not given'}</strong>${b.paymentClaimAmount != null ? `<br>Amount: <strong>${esc(peso(b.paymentClaimAmount))}</strong>` : ''}${b.paymentClaimNote ? `<br>Note: ${esc(b.paymentClaimNote)}` : ''}</p>
    ${b.paymentClaimProof ? '<p>They added a <strong>screenshot of the payment</strong>: open the reservation in the admin to see it.</p>' : ''}
    <p>Please check your Wise, GCash or bank account, then record the payment.</p>
    ${button(`${env.CLIENT_URL}/admin/reservations/${b.id}`, 'Open reservation')}`;
  return dispatch(send(env.ADMIN_NOTIFY_EMAILS, `Payment to check: ${b.referenceNo}`, 'Customer says they paid', body, { help: false }), 'adminPaymentClaim');
}

function passwordReset(u, token) {
  const url = `${env.CLIENT_URL}/reset-password?token=${encodeURIComponent(token)}`;
  const body = `
    <p>Hi ${esc(u.firstName)},</p>
    <p>We received a request to reset your password. This link expires in ${env.PASSWORD_RESET_TOKEN_TTL_MINUTES} minutes.</p>
    ${button(url, 'Reset password')}
    ${note('If you did not request this, you can ignore this email. Your password stays the same.')}`;
  return dispatch(send(u.email, 'Reset your password', 'Reset your password', body, { help: false }), 'passwordReset');
}

module.exports = {
  bookingReceived,
  bookingStatusChanged,
  paymentRecorded,
  guestTrackingLink,
  tripReceived,
  tripLink,
  tripStatusChanged,
  tripPaymentRecorded,
  adminNewTrip,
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
