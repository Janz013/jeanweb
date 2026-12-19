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
  // Reminder emails (day-before trip reminder, payment reminder). Set REMINDERS_ENABLED=false to turn off.
  if (env.NODE_ENV !== 'test' && process.env.REMINDERS_ENABLED !== 'false') {
    require('./src/services/reminderService').start();
    console.log('[reminders] checking every 30 minutes for trip and payment reminders.');
  }
  // Tours offered every day: keep their departures filled in for the coming weeks.
  if (env.NODE_ENV !== 'test' && process.env.DAILY_DEPARTURES_ENABLED !== 'false') {
    require('./src/services/dailyDepartureService').start();
  }
  // Data Privacy Act: erase personal details of reservations older than the retention period (daily).
  if (env.NODE_ENV !== 'test' && process.env.RETENTION_ENABLED !== 'false') {
    require('./src/services/privacyService').start();
    // Old staff notifications and activity-log entries (see storageService).
    require('./src/services/storageService').start();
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
