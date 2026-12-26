/**
 * Marks confirmed reservations as completed by itself the day after the tour ends (its last day, for
 * tours of several days), the same as staff pressing "Mark completed": the traveler gets the thank-you
 * email that asks for a review. Reservations still waiting for their deposit (PENDING) are left alone.
 * A cart reservation sends one email for all of its tours completed in the same run.
 * Safe with two servers: bookingService.transition only moves a reservation that is still CONFIRMED.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { today, addDays } = require('../utils/dates');
const bookings = require('./bookingService');
const activity = require('./activityLogService');
const emailService = require('./emailService');
const { DETAIL_INCLUDE } = require('./adminBookingService');

const REMARKS = 'Marked completed automatically after the tour';

/** The tour's last day has passed: a 1-day tour on the 10th is completed from the 11th. */
const ended = (b, now) => addDays(b.travelDate, Math.max(1, b.tourPackage?.durationDays ?? 1) - 1) < now;

async function complete(id) {
  try {
    return await bookings.transition(id, 'COMPLETED', { remarks: REMARKS, by: 'system' });
  } catch (err) {
    if (err instanceof ApiError) return null; // staff changed it meanwhile
    throw err;
  }
}

async function runOnce(now = today()) {
  const due = (
    await prisma.booking.findMany({
      where: { status: 'CONFIRMED', travelDate: { lt: now } },
      select: { id: true, tripId: true, travelDate: true, tourPackage: { select: { durationDays: true } } },
      orderBy: { id: 'asc' },
    })
  ).filter((b) => ended(b, now));

  const done = [];
  const byTrip = new Map();
  for (const b of due) {
    const booking = await complete(b.id);
    if (!booking) continue;
    done.push(booking.referenceNo);
    if (b.tripId) {
      byTrip.set(b.tripId, [...(byTrip.get(b.tripId) ?? []), booking.id]);
    } else {
      await bookings.afterStatusChange(booking);
    }
  }

  // Cart reservations: one email per reservation, naming the tours that were completed.
  for (const [tripId, ids] of byTrip) {
    try {
      const t = await prisma.trip.findUnique({
        where: { id: tripId },
        include: { bookings: { include: DETAIL_INCLUDE, orderBy: [{ travelDate: 'asc' }, { id: 'asc' }] } },
      });
      if (!t?.contactEmail) continue;
      const link = await bookings.freshLink({ ...t.bookings[0], tripId: t.id, trip: { referenceNo: t.referenceNo } });
      emailService.tripStatusChanged(t, { status: 'COMPLETED', changed: t.bookings.filter((b) => ids.includes(b.id)), link });
    } catch (err) {
      console.error('[auto-complete] email failed:', err.message); // the reservation stays completed
    }
  }

  if (done.length) {
    await activity.log(null, 'BOOKINGS_AUTO_COMPLETED', 'Booking', null, { reservations: done });
    console.log(`[auto-complete] marked ${done.length} reservation(s) completed`);
  }
  return { completed: done.length };
}

module.exports = { runOnce, REMARKS };
