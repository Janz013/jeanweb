const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const MailComposer = require('nodemailer/lib/mail-composer');
const env = require('./env');

/**
 * Email goes out one of four ways:
 *  - Resend's HTTPS API when RESEND_API_KEY is set (needs your own domain);
 *  - the Gmail API when GMAIL_USER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN are set:
 *    sends as your Gmail over HTTPS, so it works on Railway (which blocks SMTP ports) with no domain;
 *  - SMTP (e.g. Gmail with an App Password) when SMTP_HOST and SMTP_USER are set (handy on your own computer);
 *  - otherwise nowhere: emails are captured as JSON and logged (local dev, tests).
 */
const transporter = env.smtpConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : nodemailer.createTransport({ jsonTransport: true });

const quiet = env.NODE_ENV === 'test';

if (!env.mailConfigured && !env.isProduction && !quiet) {
  console.warn('[mailer] Email not configured: emails will be logged, not sent.');
}
if (env.mailConfigured && !quiet) {
  const via = { resend: 'Resend', gmail: 'the Gmail API', smtp: `SMTP (${env.SMTP_HOST})` }[env.emailProvider];
  console.log(`[mailer] Sending email through ${via}`);
}

/**
 * The agency logo travels inside the email (an inline attachment shown with <img src="cid:onit-logo">),
 * so inboxes that hide pictures from the web until "Display images" is clicked still show it.
 */
const LOGO_CID = 'onit-logo';
const LOGO_FILE = path.join(__dirname, '..', '..', 'assets', 'brand', 'logo-email.png');
let logoBase64 = null;
function inlineImages(html) {
  if (!html || !html.includes(`cid:${LOGO_CID}`)) return [];
  logoBase64 ??= fs.readFileSync(LOGO_FILE).toString('base64');
  return [{ filename: 'logo.png', contentType: 'image/png', cid: LOGO_CID, base64: logoBase64 }];
}
/** For nodemailer (Gmail API and SMTP): inline parts of a multipart/related message. */
const nodemailerParts = (inline) => inline.map((a) => ({ filename: a.filename, contentType: a.contentType, cid: a.cid, content: Buffer.from(a.base64, 'base64'), contentDisposition: 'inline' }));

/** Files sent with an email (e.g. a customer's payment screenshot): [{ filename, contentType, content: Buffer }]. */
const fileParts = (files = []) => files.map((f) => ({ filename: f.filename, contentType: f.contentType, content: f.content }));

const RESEND_URL = 'https://api.resend.com/emails';

/** Sends through Resend. Throws with Resend's own explanation (never the key) when it refuses. */
async function sendWithResend({ to, subject, html, text, attachments = [] }) {
  const inline = inlineImages(html);
  const all = [
    ...inline.map((a) => ({ filename: a.filename, content: a.base64, content_type: a.contentType, content_id: a.cid })),
    ...attachments.map((f) => ({ filename: f.filename, content: f.content.toString('base64'), content_type: f.contentType })),
  ];
  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
      ...(all.length && { attachments: all }),
      ...(env.MAIL_REPLY_TO && { reply_to: env.MAIL_REPLY_TO }),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Resend refused the email (${res.status}): ${body.message ?? res.statusText}`);
    err.code = `RESEND_${res.status}`;
    throw err;
  }
  return { messageId: body.id };
}

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
let gmailToken = null; // { value, expiresAt }: Google's access tokens last about an hour

/** "On-It Palawan <x@y>" → "On-It Palawan"; used as the name shown next to the Gmail address. */
const displayName = (from) => (from ?? '').match(/^\s*"?([^"<]*?)"?\s*</)?.[1]?.trim() || null;

/** Swaps the long-lived refresh token for a short-lived access token (cached until a minute before it expires). */
async function gmailAccessToken() {
  if (gmailToken && gmailToken.expiresAt > Date.now() + 60_000) return gmailToken.value;
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GMAIL_CLIENT_ID, client_secret: env.GMAIL_CLIENT_SECRET, refresh_token: env.GMAIL_REFRESH_TOKEN, grant_type: 'refresh_token' }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    // invalid_grant: the access was removed in the Google account, or expired (an app left in "Testing" mode).
    const err = new Error(`Google refused the Gmail sign-in (${body.error ?? res.status}): ${body.error_description ?? 'run node scripts/gmail-setup.js again'}`);
    err.code = body.error === 'invalid_grant' ? 'GMAIL_INVALID_GRANT' : body.error === 'invalid_client' ? 'GMAIL_INVALID_CLIENT' : `GMAIL_TOKEN_${res.status}`;
    throw err;
  }
  gmailToken = { value: body.access_token, expiresAt: Date.now() + (Number(body.expires_in) || 3600) * 1000 };
  return gmailToken.value;
}

/**
 * Sends through the Gmail API as GMAIL_USER (Gmail always sends from the signed-in address, so only the
 * name is taken from MAIL_FROM). Throws with Google's explanation, never the secrets.
 */
async function sendWithGmail({ to, subject, html, text, attachments = [] }, { retried = false } = {}) {
  const name = displayName(env.MAIL_FROM);
  const raw = await new MailComposer({
    from: name ? { name, address: env.GMAIL_USER } : env.GMAIL_USER,
    to,
    subject,
    html,
    text,
    attachments: [...nodemailerParts(inlineImages(html)), ...fileParts(attachments)],
    ...(env.MAIL_REPLY_TO && { replyTo: env.MAIL_REPLY_TO }),
  })
    .compile()
    .build();
  const token = await gmailAccessToken();
  const res = await fetch(GMAIL_SEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: raw.toString('base64url') }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && !retried) {
    gmailToken = null; // the cached token was revoked early: get a fresh one once
    return sendWithGmail({ to, subject, html, text, attachments }, { retried: true });
  }
  if (!res.ok) {
    const err = new Error(`Gmail refused the email (${res.status}): ${body.error?.message ?? res.statusText}`);
    err.code = `GMAIL_${res.status}`;
    throw err;
  }
  return { messageId: body.id };
}

async function sendMail({ to, subject, html, text, attachments = [] }) {
  if (env.emailProvider === 'resend') return sendWithResend({ to, subject, html, text, attachments });
  if (env.emailProvider === 'gmail') return sendWithGmail({ to, subject, html, text, attachments });
  const info = await transporter.sendMail({ from: env.MAIL_FROM, to, subject, html, text, attachments: [...nodemailerParts(inlineImages(html)), ...fileParts(attachments)], ...(env.MAIL_REPLY_TO && { replyTo: env.MAIL_REPLY_TO }) });
  if (!env.mailConfigured && !quiet) console.log('[mailer] (not sent)', { to, subject });
  return info;
}

// Exported as an object (not destructured by callers) so tests can spy on sendMail.
module.exports = { transporter, sendMail, sendWithResend, sendWithGmail, inlineImages, LOGO_CID };
