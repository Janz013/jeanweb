/**
 * Database storage: how much space each table takes, and cleaning up what only piles up.
 *
 * Only housekeeping data is ever deleted:
 *  - staff notifications older than NOTIFICATION_DAYS (the reservations they point to are kept);
 *  - activity-log entries older than ACTIVITY_LOG_DAYS (the audit trail of staff actions).
 * Reservations, payments, tours, reviews and messages are never deleted here: they are business
 * and tax records. Old customers' personal details are erased by privacyService instead.
 *
 * MySQL keeps the space of deleted rows inside the table file, so cleaned tables are rebuilt
 * (OPTIMIZE TABLE) to give the space back to the disk.
 */
const prisma = require('../config/prisma');
const activity = require('./activityLogService');

const NOTIFICATION_DAYS = 90;
const ACTIVITY_LOG_DAYS = 2 * 365;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Friendly names for the tables staff will recognise; others are shown as "Other". */
const LABELS = {
  bookings: 'Reservations',
  booking_guests: 'Travelers',
  booking_status_history: 'Reservation history',
  manual_payments: 'Payments',
  trips: 'Trips (several tours)',
  tour_packages: 'Tours',
  tour_images: 'Tour photos (links)',
  tour_schedules: 'Departures',
  tour_itineraries: 'Itineraries',
  tour_inclusions: 'Inclusions',
  tour_exclusions: 'Exclusions',
  destinations: 'Destinations',
  destination_images: 'Destination photos (links)',
  reviews: 'Reviews',
  inquiries: 'Messages',
  notifications: 'Staff notifications',
  activity_logs: 'Activity log',
  website_settings: 'Website settings',
  users: 'Staff accounts',
};

const cutoffs = (now) => ({
  notifications: new Date(now.getTime() - NOTIFICATION_DAYS * DAY_MS),
  activityLogs: new Date(now.getTime() - ACTIVITY_LOG_DAYS * DAY_MS),
});

/** Table sizes, straight from MySQL (fresh figures, not the cached daily statistics). */
async function tableSizes() {
  const rows = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET SESSION information_schema_stats_expiry = 0');
    return tx.$queryRawUnsafe(
      `SELECT TABLE_NAME AS name, TABLE_ROWS AS rowCount, DATA_LENGTH + INDEX_LENGTH AS bytes
         FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`
    );
  });
  return rows
    .filter((r) => !String(r.name).startsWith('_prisma'))
    .map((r) => ({ table: r.name, label: LABELS[r.name] ?? 'Other', rows: Number(r.rowCount ?? 0), bytes: Number(r.bytes ?? 0) }))
    .sort((a, b) => b.bytes - a.bytes);
}

/** Total size, the biggest tables, and what a clean-up would remove. */
async function usage({ now = new Date() } = {}) {
  const c = cutoffs(now);
  const [tables, oldNotifications, oldActivityLogs] = await Promise.all([
    tableSizes(),
    prisma.notification.count({ where: { createdAt: { lt: c.notifications } } }),
    prisma.activityLog.count({ where: { createdAt: { lt: c.activityLogs } } }),
  ]);
  return {
    totalBytes: tables.reduce((n, t) => n + t.bytes, 0),
    tables,
    cleanable: { notifications: oldNotifications, activityLogs: oldActivityLogs },
    rules: { notificationDays: NOTIFICATION_DAYS, activityLogDays: ACTIVITY_LOG_DAYS },
  };
}

/** Deletes old notifications and activity-log entries, then gives the space back. */
async function cleanUp(req = null, { now = new Date() } = {}) {
  const c = cutoffs(now);
  const before = (await tableSizes()).reduce((n, t) => n + t.bytes, 0);
  const [notifications, activityLogs] = await Promise.all([
    prisma.notification.deleteMany({ where: { createdAt: { lt: c.notifications } } }),
    prisma.activityLog.deleteMany({ where: { createdAt: { lt: c.activityLogs } } }),
  ]);
  const removed = { notifications: notifications.count, activityLogs: activityLogs.count };
  const touched = [removed.notifications && '`notifications`', removed.activityLogs && '`activity_logs`'].filter(Boolean);
  if (touched.length) await prisma.$queryRawUnsafe(`OPTIMIZE TABLE ${touched.join(', ')}`);
  const after = (await tableSizes()).reduce((n, t) => n + t.bytes, 0);
  const result = { removed, freedBytes: Math.max(0, before - after) };
  if (touched.length || req) await activity.log(req, 'STORAGE_CLEANED', null, null, result);
  return result;
}

/** Runs a few minutes after start-up, then once a day. */
function start({ everyMs = 24 * 60 * 60 * 1000, firstAfterMs = 10 * 60 * 1000 } = {}) {
  const run = () => cleanUp().catch((err) => console.error('[storage] clean-up failed:', err.message));
  const first = setTimeout(run, firstAfterMs);
  const timer = setInterval(run, everyMs);
  first.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}

module.exports = { usage, cleanUp, start, NOTIFICATION_DAYS, ACTIVITY_LOG_DAYS };
