/**
 * The website's timed jobs, in one place:
 * - reminder emails (day-before trip reminder, payment reminder),
 * - marking confirmed reservations completed the day after the tour,
 * - departures for tours that run every day,
 * - the Data Privacy Act clean-up of old personal details,
 * - removing old staff notifications and activity-log entries.
 *
 * Two things can start them:
 * - the server's own timer (start(), every few minutes while the server runs), and
 * - an outside cron job calling POST /api/cron/run (see routes/cronRoutes.js), for hosts such as
 *   Hostinger web hosting that may pause the app when nobody visits. The call also wakes it up.
 * Each job remembers when it last ran and only runs again once its interval has passed, and never
 * runs twice at the same moment, so both can be on together.
 */
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const TASKS = [
  { name: 'reminders', everyMs: 30 * MINUTE, envFlag: 'REMINDERS_ENABLED', run: () => require('./reminderService').runOnce() },
  { name: 'autoComplete', everyMs: HOUR, envFlag: 'AUTO_COMPLETE_ENABLED', run: () => require('./autoCompleteService').runOnce() },
  { name: 'dailyDepartures', everyMs: 6 * HOUR, envFlag: 'DAILY_DEPARTURES_ENABLED', run: () => require('./dailyDepartureService').fill() },
  { name: 'retention', everyMs: 24 * HOUR, envFlag: 'RETENTION_ENABLED', run: () => require('./privacyService').runRetention() },
  { name: 'storage', everyMs: 24 * HOUR, envFlag: 'RETENTION_ENABLED', run: () => require('./storageService').cleanUp() },
];

// A cron job every 30 minutes never lands exactly 30 minutes apart: allow a little early.
const EARLY_MS = 2 * MINUTE;

const lastRun = new Map(); // task name -> time it last started (this server process)
const running = new Set();

const enabled = (task) => process.env[task.envFlag] !== 'false';

/**
 * Runs every job that is due. Returns what happened, for the cron response and the logs:
 * { ran: [names], skipped: [names], failed: [names] }. Never throws.
 */
async function runDue({ now = Date.now() } = {}) {
  const result = { ran: [], skipped: [], failed: [] };
  for (const task of TASKS) {
    const last = lastRun.get(task.name);
    const due = last === undefined || now - last >= task.everyMs - EARLY_MS;
    if (!enabled(task) || !due || running.has(task.name)) {
      result.skipped.push(task.name);
      continue;
    }
    running.add(task.name);
    lastRun.set(task.name, now);
    try {
      await task.run();
      result.ran.push(task.name);
    } catch (err) {
      console.error(`[tasks] ${task.name} failed:`, err.message);
      result.failed.push(task.name);
      lastRun.delete(task.name); // try again on the next call
    } finally {
      running.delete(task.name);
    }
  }
  return result;
}

/** The server's own timer: first check soon after start-up, then every 5 minutes. Returns a stop function. */
function start({ everyMs = 5 * MINUTE, firstAfterMs = 15 * 1000 } = {}) {
  const tick = () => runDue().catch((err) => console.error('[tasks] failed:', err.message));
  const first = setTimeout(tick, firstAfterMs);
  const timer = setInterval(tick, everyMs);
  first.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}

/** For tests: forget when the jobs last ran. */
function reset() {
  lastRun.clear();
  running.clear();
}

module.exports = { runDue, start, reset, TASKS };
