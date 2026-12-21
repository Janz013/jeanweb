const env = require('./src/config/env'); // validates env first; exits on misconfiguration
const app = require('./src/app');
const prisma = require('./src/config/prisma');

const server = app.listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  // Say at startup whether booking emails can actually go out, instead of failing silently later.
  if (env.emailProvider === 'resend' && env.NODE_ENV !== 'test') {
    console.log('[mailer] Sending email through Resend (RESEND_API_KEY is set).');
  } else if (env.smtpConfigured && env.NODE_ENV !== 'test') {
    require('./src/config/mailer')
      .transporter.verify()
      .then(() => console.log(`[mailer] SMTP ready (${env.SMTP_HOST}): booking emails will be sent.`))
      .catch((err) => console.error(`[mailer] SMTP login FAILED (${err.code ?? 'error'}): emails will not arrive. Run: node scripts/test-email.js you@example.com`));
  }
  // Timed jobs (see src/services/scheduledTasks.js): reminder emails every 30 minutes, daily-tour
  // departures every 6 hours, privacy and storage clean-up once a day. Each can be turned off with
  // REMINDERS_ENABLED / DAILY_DEPARTURES_ENABLED / RETENTION_ENABLED=false. A host that pauses the app
  // can also run them from a cron job: POST /api/cron/run with CRON_SECRET.
  if (env.NODE_ENV !== 'test') {
    require('./src/services/scheduledTasks').start();
    if (process.env.REMINDERS_ENABLED !== 'false') console.log('[reminders] checking every 30 minutes for trip and payment reminders.');
    if (env.CRON_SECRET) console.log('[cron] POST /api/cron/run is on (CRON_SECRET is set).');
  }
});

async function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
});
