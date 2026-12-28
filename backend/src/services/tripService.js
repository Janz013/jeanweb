/**
 * Trips: several tours reserved in one checkout ("batch reservation").
 * - All or nothing: every tour is reserved in ONE transaction, so if any date fills up meanwhile,
 *   nothing is booked and the customer is told which tour to change.
 * - ONE reference for the whole cart (OIP-261222-ABCDEF). Each tour is a line of it with its own
 *   departure (OIP-261222-ABCDEF-1, -2…), so manifests and dates stay right. Staff confirm, take payment
 *   for and print the whole reservation at once (adminTripService), or act on a single tour.
 * - The customer gets one email and one private link for the whole reservation. The same token also opens
 *   each reservation's own page (its hash is stored on every booking of the trip).
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { randomToken, sha256, safeEqualHex } = require('../utils/tokens');
const { generateReferenceNo } = require('../utils/referenceNo');
const { ymdOf } = require('../utils/dates');
const bookings = require('./bookingService');
const emailService = require('./emailService');
const notify = require('./notificationService');

const MAX_TOURS = 5;
const TRIP_INCLUDE = { bookings: { include: bookings.OWNER_INCLUDE, orderBy: [{ travelDate: 'asc' }, { id: 'asc' }] } };
const NOT_FOUND = 'Trip not found, or the link has expired. Request a new link below.';

const dateLabel = (d) => new Date(`${ymdOf(d)}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Name the tour in an error, so the customer knows which one to change. */
function itemError(err, index, label) {
  if (!(err instanceof ApiError)) return err;
  return new ApiError(err.statusCode, `${label}: ${err.message}`, [{ field: `items[${index}]`, message: err.message }]);
}

/** Same request sent twice: return the first trip with a fresh link (the old one stops working). */
async function replay(existing, email) {
  if (existing.contactEmail !== email) throw ApiError.conflict('This reservation request was already used. Please reload the page and try again.');
  const guestToken = randomToken();
  const hash = sha256(guestToken);
  await prisma.$transaction([
    prisma.trip.update({ where: { id: existing.id }, data: { guestAccessTokenHash: hash } }),
    prisma.booking.updateMany({ where: { tripId: existing.id }, data: { guestAccessTokenHash: hash } }),
  ]);
  const trip = await prisma.trip.findUnique({ where: { id: existing.id }, include: TRIP_INCLUDE });
  return { trip, guestToken, duplicate: true };
}

/** @returns {{ trip, guestToken: string, duplicate: boolean }} */
async function createTrip(input, { idempotencyKey }) {
  const items = input.items;
  if (items.length > MAX_TOURS) throw ApiError.unprocessable(`A trip can have at most ${MAX_TOURS} tours`);
  const seen = new Set();
  items.forEach((it, i) => {
    if (seen.has(it.scheduleId)) throw ApiError.unprocessable('The same departure is in your trip twice', [{ field: `items[${i}].scheduleId`, message: 'Already in this trip' }]);
    seen.add(it.scheduleId);
  });
  const contact = bookings.resolveContact(input.contact);

  const existing = await prisma.trip.findUnique({ where: { idempotencyKey } });
  if (existing) return replay(existing, contact.email);

  // Labels for error messages ("Underground River Tour on Dec 20, 2026: This schedule is no longer open").
  const schedules = await prisma.tourSchedule.findMany({ where: { id: { in: items.map((i) => i.scheduleId) } }, include: { tourPackage: { select: { title: true } } } });
  const label = (id) => {
    const s = schedules.find((x) => x.id === id);
    return s ? `${s.tourPackage.title} on ${dateLabel(s.departureDate)}` : 'One of the tours';
  };

  const guestToken = randomToken();
  const hash = sha256(guestToken);
  let trip;
  for (let attempt = 1; ; attempt++) {
    try {
      trip = await prisma.$transaction(
        async (tx) => {
          // Never a reference a single reservation already has (same format).
          let ref;
          do ref = generateReferenceNo();
          while (await tx.booking.findUnique({ where: { referenceNo: ref }, select: { id: true } }));
          const t = await tx.trip.create({
            data: { referenceNo: ref, contactName: contact.name, contactEmail: contact.email, contactPhone: contact.phone, guestAccessTokenHash: hash, idempotencyKey, termsAcceptedAt: new Date() },
          });
          for (const [i, it] of items.entries()) {
            try {
              await bookings.createInTx(tx, { scheduleId: it.scheduleId, numTravelers: it.numTravelers, tourType: it.tourType, vehicleId: it.vehicleId || null, contact, specialRequests: input.specialRequests, meetingPlace: it.meetingPlace, guestTokenHash: hash, tripId: t.id, referenceNo: `${ref}-${i + 1}` });
            } catch (err) {
              throw itemError(err, i, label(it.scheduleId));
            }
          }
          return tx.trip.findUnique({ where: { id: t.id }, include: TRIP_INCLUDE });
        },
        { timeout: 20000 }
      );
      break;
    } catch (err) {
      if (bookings.isUniqueOn(err, 'idempotency')) {
        const winner = await prisma.trip.findUnique({ where: { idempotencyKey } });
        if (winner) return replay(winner, contact.email);
      }
      if (bookings.isUniqueOn(err, 'reference') && attempt < 5) continue;
      throw err;
    }
  }

  // After commit: notifications must never roll back a trip.
  emailService.tripReceived(trip, { guestToken });
  emailService.adminNewTrip(trip);
  notify.notifyStaff({
    type: 'BOOKING',
    title: 'New reservation',
    message: `${trip.referenceNo}: ${trip.bookings.length} tours (${trip.bookings.map((b) => b.tourPackage.title).join(', ')})`,
    link: `/admin/trips/${trip.id}`,
  });
  return { trip, guestToken, duplicate: false };
}

/** Reference + token from the emailed link. Same 404 for a wrong reference or a wrong token. */
async function getByGuestToken(referenceNo, token) {
  const t = await prisma.trip.findUnique({ where: { referenceNo }, include: TRIP_INCLUDE });
  if (!t || !token || !safeEqualHex(sha256(token), t.guestAccessTokenHash)) throw ApiError.notFound(NOT_FOUND);
  return t;
}

/**
 * "Find my reservation" with a trip reference. Returns false when there is no such trip (the
 * caller then tries single reservations). Never reveals a match to the caller.
 */
async function requestLink(referenceNo, email) {
  const t = await prisma.trip.findUnique({ where: { referenceNo }, include: TRIP_INCLUDE });
  if (!t) return false;
  if (t.contactEmail !== email) return true;
  const token = randomToken();
  const hash = sha256(token);
  await prisma.$transaction([
    prisma.trip.update({ where: { id: t.id }, data: { guestAccessTokenHash: hash } }),
    prisma.booking.updateMany({ where: { tripId: t.id }, data: { guestAccessTokenHash: hash } }),
  ]);
  emailService.tripLink(t, token);
  return true;
}

module.exports = { createTrip, getByGuestToken, requestLink, MAX_TOURS };
