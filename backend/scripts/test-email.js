/**
 * Sends one test email with the email settings (Gmail API, Resend, or SMTP), and explains what
 * went wrong if it fails. On Railway: open the service's shell, or run `railway run node scripts/test-email.js you@example.com`.
 *   node scripts/test-email.js you@example.com
 * Never prints the password.
 */
const env = require('../src/config/env');
const { transporter, sendWithResend, sendWithGmail } = require('../src/config/mailer');

const to = process.argv[2];
if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
  console.error('Usage: node scripts/test-email.js you@example.com');
  process.exit(1);
}
if (!env.mailConfigured) {
  console.error('Email is not set up: set the GMAIL_ variables (run node scripts/gmail-setup.js), RESEND_API_KEY, or SMTP_HOST, SMTP_USER and SMTP_PASS. See docs/EMAIL_SETUP.md.');
  process.exit(1);
}

const HINTS = {
  EAUTH: 'The server refused the username or password. For Gmail, SMTP_PASS must be a 16-letter App Password (not your normal password), and SMTP_USER the full Gmail address.',
  ECONNECTION: 'Could not connect. Check SMTP_HOST and SMTP_PORT (Gmail: smtp.gmail.com, 465 with SMTP_SECURE=true).',
  ETIMEDOUT: 'The connection timed out. Your network or antivirus may block the port; try 587 with SMTP_SECURE=false.',
  ESOCKET: 'TLS problem: use port 465 with SMTP_SECURE=true, or port 587 with SMTP_SECURE=false.',
};

const RESEND_HINTS = {
  RESEND_401: 'The API key is wrong or was deleted. Create a new one in Resend → API Keys and paste it into RESEND_API_KEY.',
  RESEND_403: 'MAIL_FROM must use the domain you verified in Resend → Domains (for example: Travel and Tours <bookings@yourdomain.com>). Until the domain is verified, Resend only sends to your own Resend account email.',
  RESEND_422: 'Check MAIL_FROM: it must look like  Name <bookings@yourdomain.com>.',
  RESEND_429: 'Too many emails: the free plan sends up to 100 a day.',
};

const GMAIL_HINTS = {
  GMAIL_INVALID_GRANT: 'Google no longer accepts the saved sign-in. Usually the Google Cloud app was left in "Testing" (keys stop after 7 days) or the access was removed at myaccount.google.com/permissions. Set the app to "In production", run node scripts/gmail-setup.js again, and replace GMAIL_REFRESH_TOKEN.',
  GMAIL_INVALID_CLIENT: 'GMAIL_CLIENT_ID or GMAIL_CLIENT_SECRET is wrong. Copy them again from Google Cloud → Credentials.',
  GMAIL_403: 'The Gmail API is not turned on for the Google Cloud project, or GMAIL_USER is not the account you signed in with. Enable "Gmail API" in Google Cloud → APIs & Services.',
  GMAIL_429: 'Gmail\'s daily sending limit was reached (about 500 a day for a normal Gmail). It resets within 24 hours.',
};

async function viaGmail() {
  console.log(`Using the Gmail API as ${env.GMAIL_USER}`);
  try {
    const info = await sendWithGmail({ to, subject: 'Test email from your booking website', text: 'If you can read this, the website can send booking emails.', html: '<p>If you can read this, the website can send booking emails.</p>' });
    console.log(`Sent to ${to} (id ${info.messageId}). Check the inbox, and the spam folder the first time.`);
  } catch (err) {
    console.error(`Failed: ${err.message}`);
    if (GMAIL_HINTS[err.code]) console.error(`Hint: ${GMAIL_HINTS[err.code]}`);
    process.exit(1);
  }
}

async function viaResend() {
  console.log(`Using Resend as ${env.MAIL_FROM}`);
  try {
    const info = await sendWithResend({ to, subject: 'Test email from your booking website', text: 'If you can read this, the website can send booking emails.', html: '<p>If you can read this, the website can send booking emails.</p>' });
    console.log(`Sent to ${to} (id ${info.messageId}). Check the inbox, and the spam folder the first time.`);
  } catch (err) {
    console.error(`Failed: ${err.message}`);
    if (RESEND_HINTS[err.code]) console.error(`Hint: ${RESEND_HINTS[err.code]}`);
    process.exit(1);
  }
}

(async () => {
  if (env.emailProvider === 'resend') return viaResend();
  if (env.emailProvider === 'gmail') return viaGmail();
  console.log(`Using ${env.SMTP_HOST}:${env.SMTP_PORT} (secure=${env.SMTP_SECURE}) as ${env.SMTP_USER}`);
  try {
    await transporter.verify();
    const info = await transporter.sendMail({
      from: env.MAIL_FROM,
      to,
      subject: 'Test email from your booking website',
      text: 'If you can read this, the website can send booking emails.',
    });
    console.log(`Sent to ${to} (message id ${info.messageId}). Check the inbox, and the spam folder the first time.`);
  } catch (err) {
    console.error(`Failed: ${err.code ?? ''} ${err.message}`);
    if (HINTS[err.code]) console.error(`Hint: ${HINTS[err.code]}`);
    process.exit(1);
  }
})();
