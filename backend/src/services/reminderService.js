/**
 * Automatic reminder emails, each sent at most once per reservation:
 * - trip reminder: the day before the tour (pick-up time and pick-up location),
 * - payment reminder: up to PAYMENT_REMINDER_DAYS before the tour, while an accepted reservation
 *   still waits for its 50% deposit (the rest is paid in person on the tour day).
 * Every send is claimed first with a conditional update, so two servers never send the same email.
 */
const prisma = require('../config/prisma');
const { today, addDays } = require('../utils/dates');
const emailService = require('./emailService');
const { depositDue } = require('../utils/deposit');

const PAYMENT_REMINDER_DAYS = 3;
const INCLUDE = { tourPackage: true, schedule: true };

async function claim(id, field) {
  const { count } = await prisma.booking.updateMany({ where: { id, [field]: null }, data: { [field]: new Date() } });
  return count === 1;
}

/** The send failed (e.g. Gmail sign-in expired): release the claim so the next run tries again. */
async function release(id, field) {
  await prisma.booking.update({ where: { id }, data: { [field]: null } });
}

async function sendTripReminders(now = today()) {
  const tomorrow = addDays(now, 1);
  const due = await prisma.booking.findMany({ where: { status: 'CONFIRMED', travelDate: tomorrow, tripReminderSentAt: null, partnerAgency: null }, include: INCLUDE });
  let sent = 0;
  for (const b of due) {
    if (!(await claim(b.id, 'tripReminderSentAt'))) continue;
    const result = await emailService.tripReminder(b);
    if (result?.failed) {
      await release(b.id, 'tripReminderSentAt');
      continue;
    }
    sent += 1;
  }
  return sent;
}

async function sendPaymentReminders(now = today()) {
  const due = await prisma.booking.findMany({
    where: {
      status: 'PENDING',
      acceptedAt: { not: null },
      paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
      travelDate: { gt: now, lte: addDays(now, PAYMENT_REMINDER_DAYS) },
      paymentReminderSentAt: null,
      // Someone already told us they paid: let staff check it first.
      paymentClaimedAt: null,
    },
    include: INCLUDE,
  });
  let sent = 0;
  for (const b of due) {
    if (!depositDue(b).gt(0)) continue;
    if (!(await claim(b.id, 'paymentReminderSentAt'))) continue;
    const result = await emailService.paymentReminder(b);
    if (result?.failed) {
      await release(b.id, 'paymentReminderSentAt');
      continue;
    }
    sent += 1;
  }
  return sent;
}

async function runOnce() {
  const trip = await sendTripReminders();
  const payment = await sendPaymentReminders();
  if (trip || payment) console.log(`[reminders] sent ${trip} trip and ${payment} payment reminder(s)`);
  return { trip, payment };
}

/** Runs shortly after start-up, then every 30 minutes. Returns a stop function. */
function start({ everyMs = 30 * 60 * 1000, firstAfterMs = 60 * 1000 } = {}) {
  const run = () => runOnce().catch((err) => console.error('[reminders] failed:', err.message));
  const first = setTimeout(run, firstAfterMs);
  const timer = setInterval(run, everyMs);
  first.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}

module.exports = { sendTripReminders, sendPaymentReminders, runOnce, start, PAYMENT_REMINDER_DAYS };
