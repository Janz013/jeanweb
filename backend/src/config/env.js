// Always backend/.env, whichever folder the process was started from (e.g. the project folder on a VPS).
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env'), quiet: true });

const { AGENCY_NAME } = require('./brand');
const str = (name, fallback) => {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
};
const int = (name, fallback) => {
  const v = str(name);
  const n = v === undefined ? fallback : Number.parseInt(v, 10);
  if (!Number.isFinite(n)) throw new Error(`Env ${name} must be an integer`);
  return n;
};
const bool = (name, fallback) => {
  const v = str(name);
  return v === undefined ? fallback : ['1', 'true', 'yes'].includes(v.toLowerCase());
};

const env = {
  NODE_ENV: str('NODE_ENV', 'development'),
  PORT: int('PORT', 5000),
  CLIENT_URLS: str('CLIENT_URLS', 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  CLIENT_URL: str('CLIENT_URL', 'http://localhost:5173'),
  APP_TIMEZONE: str('APP_TIMEZONE', 'Asia/Manila'),

  DATABASE_URL: str('DATABASE_URL'),

  JWT_SECRET: str('JWT_SECRET'),
  JWT_EXPIRES_IN: str('JWT_EXPIRES_IN', '1d'),
  JWT_REMEMBER_EXPIRES_IN: str('JWT_REMEMBER_EXPIRES_IN', '30d'),
  AUTH_COOKIE_NAME: str('AUTH_COOKIE_NAME', 'tt_session'),
  BCRYPT_SALT_ROUNDS: int('BCRYPT_SALT_ROUNDS', 12),
  PASSWORD_RESET_TOKEN_TTL_MINUTES: int('PASSWORD_RESET_TOKEN_TTL_MINUTES', 30),

  BOOKING_REF_PREFIX: str('BOOKING_REF_PREFIX', 'BKG'),

  MAX_UPLOAD_SIZE_MB: int('MAX_UPLOAD_SIZE_MB', 5),
  CLOUDINARY_CLOUD_NAME: str('CLOUDINARY_CLOUD_NAME'),
  CLOUDINARY_API_KEY: str('CLOUDINARY_API_KEY'),
  CLOUDINARY_API_SECRET: str('CLOUDINARY_API_SECRET'),
  CLOUDINARY_FOLDER: str('CLOUDINARY_FOLDER', 'travel-tours'),

  SMTP_HOST: str('SMTP_HOST'),
  SMTP_PORT: int('SMTP_PORT', 587),
  SMTP_SECURE: bool('SMTP_SECURE', false),
  SMTP_USER: str('SMTP_USER'),
  SMTP_PASS: str('SMTP_PASS'),
  MAIL_FROM: str('MAIL_FROM', `${AGENCY_NAME} <no-reply@example.com>`),
  // Where customer replies go (e.g. the office Gmail) when MAIL_FROM is a no-reply address.
  MAIL_REPLY_TO: str('MAIL_REPLY_TO'),
  // Resend (resend.com) sends email over HTTPS. Used instead of SMTP when set: hosts such as
  // Railway block SMTP ports on cheaper plans.
  RESEND_API_KEY: str('RESEND_API_KEY'),
  // Gmail API: sends as your own Gmail over HTTPS (works on Railway's Hobby plan, no domain needed).
  // Get these with `node scripts/gmail-setup.js` (see docs/EMAIL_SETUP.md).
  GMAIL_USER: str('GMAIL_USER'),
  GMAIL_CLIENT_ID: str('GMAIL_CLIENT_ID'),
  GMAIL_CLIENT_SECRET: str('GMAIL_CLIENT_SECRET'),
  GMAIL_REFRESH_TOKEN: str('GMAIL_REFRESH_TOKEN'),
  ADMIN_NOTIFY_EMAILS: str('ADMIN_NOTIFY_EMAILS', '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  // Secret for POST /api/cron/run (an outside cron job runs the timed jobs). Empty = that address is off.
  CRON_SECRET: str('CRON_SECRET'),

  TEST_DATABASE_URL: str('TEST_DATABASE_URL'),
};

env.isProduction = env.NODE_ENV === 'production';

// On Railway the website's own address is known: allow it and use it in email links, so a
// first deploy works before CLIENT_URL is set. CLIENT_URL (e.g. your own domain) always wins.
const railwayUrl = process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : null;
if (railwayUrl && !str('CLIENT_URL')) env.CLIENT_URL = railwayUrl;
env.CLIENT_URL = env.CLIENT_URL.replace(/\/$/, '');
env.CLIENT_URLS = [...new Set([...env.CLIENT_URLS, env.CLIENT_URL, ...(railwayUrl ? [railwayUrl] : [])])];

// ── Startup validation ──
const errors = [];
if (!env.DATABASE_URL) errors.push('DATABASE_URL is required');
if (!env.JWT_SECRET) errors.push('JWT_SECRET is required');
if (env.isProduction && (env.JWT_SECRET || '').length < 32) {
  errors.push('JWT_SECRET must be at least 32 characters in production');
}
if (env.CRON_SECRET && env.CRON_SECRET.length < 32) errors.push('CRON_SECRET must be at least 32 characters (or leave it empty)');
if (errors.length) {
  console.error(`Invalid environment configuration:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}

env.cloudinaryConfigured = Boolean(
  env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
);
// Until Cloudinary keys are set, development keeps uploads on this computer (never in production,
// where the server's disk is temporary).
env.UPLOAD_DIR = process.env.UPLOAD_DIR || require('path').join(__dirname, '..', '..', 'uploads');
env.localUploads = !env.cloudinaryConfigured && !env.isProduction;
// Needs a host AND a user: the template ships with a Mailtrap host but no credentials.
env.smtpConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER);
env.gmailConfigured = Boolean(env.GMAIL_USER && env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN);
env.emailProvider = env.RESEND_API_KEY ? 'resend' : env.gmailConfigured ? 'gmail' : env.smtpConfigured ? 'smtp' : null;
env.mailConfigured = env.emailProvider !== null;

module.exports = Object.freeze(env);
