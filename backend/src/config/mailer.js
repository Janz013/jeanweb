const nodemailer = require('nodemailer');
const env = require('./env');

/**
 * Email goes out one of three ways:
 *  - Resend's HTTPS API when RESEND_API_KEY is set (production on Railway, which blocks SMTP ports);
 *  - SMTP (e.g. Gmail) when SMTP_HOST and SMTP_USER are set (handy on your own computer);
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

const RESEND_URL = 'https://api.resend.com/emails';

/** Sends through Resend. Throws with Resend's own explanation (never the key) when it refuses. */
async function sendWithResend({ to, subject, html, text }) {
  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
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

async function sendMail({ to, subject, html, text }) {
  if (env.emailProvider === 'resend') return sendWithResend({ to, subject, html, text });
  const info = await transporter.sendMail({ from: env.MAIL_FROM, to, subject, html, text, ...(env.MAIL_REPLY_TO && { replyTo: env.MAIL_REPLY_TO }) });
  if (!env.mailConfigured && !quiet) console.log('[mailer] (not sent)', { to, subject });
  return info;
}

// Exported as an object (not destructured by callers) so tests can spy on sendMail.
module.exports = { transporter, sendMail, sendWithResend };
