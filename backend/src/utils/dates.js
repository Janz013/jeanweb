const env = require('../config/env');

const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" for a Date in the app time zone (Asia/Manila). */
function localYmd(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: env.APP_TIMEZONE }).format(date);
}

/** Parse "YYYY-MM-DD" into a UTC-midnight Date (how Prisma stores @db.Date). */
function dateOnly(ymd) {
  if (ymd instanceof Date) return new Date(`${ymdOf(ymd)}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd))) return null;
  const d = new Date(`${ymd}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || ymdOf(d) !== ymd ? null : d;
}

/** "YYYY-MM-DD" of a UTC-midnight Date (for @db.Date values). */
const ymdOf = (date) => (date ? date.toISOString().slice(0, 10) : null);

/** Today's calendar date in Manila as a UTC-midnight Date. */
const today = () => dateOnly(localYmd());

const addDays = (date, n) => new Date(date.getTime() + n * DAY_MS);

/** Whole days from `from` to `to` (both date-only). */
const daysBetween = (from, to) => Math.round((to.getTime() - from.getTime()) / DAY_MS);

module.exports = { localYmd, dateOnly, ymdOf, today, addDays, daysBetween, DAY_MS };
