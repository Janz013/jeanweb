/**
 * Deleting past reservations (ADMIN): the admin picks dates, ticks reservations and deletes them for good.
 *
 * Only reservations whose travel date has passed (before today, Manila time) can be listed or deleted.
 * Deleting one removes its travelers, history and recorded payments with it. A guest review is kept on the
 * tour page: only its link to the reservation is cleared. A trip (several tours sent together) is removed
 * once none of its reservations is left; staff notifications pointing at a deleted reservation and any
 * payment screenshot the customer sent go too.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const activity = require('./activityLogService');
const proofs = require('./paymentProofService');
const { dateOnly, today, ymdOf } = require('../utils/dates');

const LIST_LIMIT = 500;
const DELETE_LIMIT = 500;

/** Past reservations with a travel date from `from` (optional) to `to`, newest first. */
async function list({ from, to }) {
  const start = from ? dateOnly(from) : null;
  const end = dateOnly(to);
  if ((from && !start) || !end) throw ApiError.badRequest('Please choose valid dates');
  if (start && start > end) throw ApiError.badRequest('The "From" date must be on or before the "To" date');
  const where = { travelDate: { ...(start && { gte: start }), lte: end, lt: today() } };
  const [rows, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      orderBy: [{ travelDate: 'desc' }, { id: 'desc' }],
      take: LIST_LIMIT,
      select: {
        id: true,
        referenceNo: true,
        contactName: true,
        travelDate: true,
        numTravelers: true,
        status: true,
        paymentStatus: true,
        partnerAgency: true,
        tourPackage: { select: { title: true } },
        reviews: { select: { id: true } },
        _count: { select: { payments: true } },
      },
    }),
    prisma.booking.count({ where }),
  ]);
  return {
    items: rows.map((b) => ({
      id: b.id,
      referenceNo: b.referenceNo,
      contactName: b.contactName,
      tourTitle: b.tourPackage?.title ?? null,
      travelDate: ymdOf(b.travelDate),
      numTravelers: b.numTravelers,
      status: b.status,
      paymentStatus: b.paymentStatus,
      partnerAgency: b.partnerAgency,
      hasReview: b.reviews.length > 0,
      payments: b._count.payments,
    })),
    total,
    limit: LIST_LIMIT,
  };
}

/** Deletes the given past reservations. All or nothing: one that is not in the past stops the whole delete. */
async function removeMany(ids, req) {
  const unique = [...new Set(ids)];
  if (!unique.length) throw ApiError.badRequest('Tick at least one reservation');
  if (unique.length > DELETE_LIMIT) throw ApiError.badRequest(`Delete at most ${DELETE_LIMIT} reservations at a time`);

  const result = await prisma.$transaction(async (tx) => {
    const found = await tx.booking.findMany({
      where: { id: { in: unique } },
      select: { id: true, referenceNo: true, travelDate: true, status: true, numTravelers: true, scheduleId: true, tripId: true, paymentClaimProof: true },
    });
    if (found.length !== unique.length) throw ApiError.notFound('Some of these reservations no longer exist. Please reload the list.');
    const now = today();
    if (found.some((b) => b.travelDate >= now)) throw ApiError.badRequest('Only reservations whose travel date has passed can be deleted');

    await tx.review.updateMany({ where: { bookingId: { in: unique } }, data: { bookingId: null } });
    await tx.manualPayment.deleteMany({ where: { bookingId: { in: unique } } });
    await tx.booking.deleteMany({ where: { id: { in: unique } } }); // travelers and history go with them

    // Departures keep counting only the travelers still booked on them.
    const seats = new Map();
    for (const b of found) if (!['REJECTED', 'CANCELLED'].includes(b.status)) seats.set(b.scheduleId, (seats.get(b.scheduleId) ?? 0) + b.numTravelers);
    for (const [scheduleId, n] of seats) {
      await tx.$executeRaw`UPDATE tour_schedules SET reserved_slots = GREATEST(reserved_slots - ${n}, 0), updated_at = NOW(3) WHERE id = ${scheduleId}`;
    }

    const tripIds = [...new Set(found.map((b) => b.tripId).filter(Boolean))];
    const trips = tripIds.length ? await tx.trip.deleteMany({ where: { id: { in: tripIds }, bookings: { none: {} } } }) : { count: 0 };
    await tx.notification.deleteMany({ where: { link: { in: unique.map((id) => `/admin/reservations/${id}`) } } });

    return { deleted: found.length, trips: trips.count, referenceNos: found.map((b) => b.referenceNo).sort(), proofKeys: found.map((b) => b.paymentClaimProof) };
  });
  proofs.removeAll(result.proofKeys);

  await activity.log(req, 'BOOKINGS_DELETED', 'Booking', null, { count: result.deleted, referenceNos: result.referenceNos.slice(0, 100) });
  return { deleted: result.deleted, trips: result.trips };
}

module.exports = { list, removeMany, LIST_LIMIT, DELETE_LIMIT };
