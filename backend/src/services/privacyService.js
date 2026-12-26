/**
 * Personal data under the Data Privacy Act (RA 10173): erasing a customer's details on request,
 * and erasing old reservations and inquiries automatically after the retention period.
 *
 * Erasing removes what identifies the person (name, email, phone, hotel, notes, traveler details)
 * but keeps the reservation's numbers (tour, date, travelers, amounts, payments), which the
 * business must keep for its books and taxes.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const activity = require('./activityLogService');
const proofs = require('./paymentProofService');
const { today } = require('../utils/dates');

const ERASED_NAME = 'Erased customer';
const ERASED_EMAIL = 'erased@erased.invalid';
const ERASED_TEXT = '(erased)';
// A trip's link hash cannot be empty; no token hashes to this.
const NO_TOKEN = '0'.repeat(64);
const DEFAULT_RETENTION_YEARS = 5;

/** Erase the personal details of these reservations (and of their travelers and reviews). */
async function eraseBookings(tx, ids, now) {
  if (!ids.length) return 0;
  const where = { id: { in: ids } };
  const screenshots = await tx.booking.findMany({ where: { ...where, paymentClaimProof: { not: null } }, select: { paymentClaimProof: true } });
  const r = await tx.booking.updateMany({
    where,
    data: {
      contactName: ERASED_NAME,
      contactEmail: ERASED_EMAIL,
      contactPhone: '-',
      specialRequests: null,
      meetingPlace: null,
      adminNotes: null,
      guestAccessTokenHash: null,
      paymentClaimReference: null,
      paymentClaimNote: null,
      paymentClaimProof: null,
      cancelRequestReason: null,
      personalDataErasedAt: now,
    },
  });
  await tx.bookingGuest.updateMany({ where: { bookingId: { in: ids } }, data: { fullName: ERASED_NAME, birthDate: null, gender: null, nationality: null } });
  await tx.review.updateMany({ where: { bookingId: { in: ids } }, data: { reviewerName: 'Former guest' } });
  proofs.removeAll(screenshots.map((b) => b.paymentClaimProof)); // payment screenshots are personal data too
  // Staff notifications quote names and references.
  await tx.notification.deleteMany({ where: { link: { in: ids.map((id) => `/admin/reservations/${id}`) } } });
  return r.count;
}

async function eraseTrips(tx, ids, now) {
  if (!ids.length) return 0;
  const r = await tx.trip.updateMany({
    where: { id: { in: ids } },
    data: { contactName: ERASED_NAME, contactEmail: ERASED_EMAIL, contactPhone: '-', guestAccessTokenHash: NO_TOKEN, personalDataErasedAt: now },
  });
  return r.count;
}

async function eraseInquiries(tx, ids, now) {
  if (!ids.length) return 0;
  const r = await tx.inquiry.updateMany({
    where: { id: { in: ids } },
    data: { name: ERASED_NAME, email: ERASED_EMAIL, phone: null, subject: ERASED_TEXT, message: ERASED_TEXT, response: null, personalDataErasedAt: now },
  });
  await tx.inquiryReply.deleteMany({ where: { inquiryId: { in: ids } } }); // replies can repeat their details
  await tx.notification.deleteMany({ where: { link: { in: ids.map((id) => `/admin/inquiries/${id}`) } } });
  return r.count;
}

/**
 * Erase everything held about the person with this email. Refused while they have a reservation
 * that is still pending or an upcoming confirmed tour: cancel or finish it first.
 */
async function eraseCustomer(email, req) {
  const [bookings, trips, inquiries] = await Promise.all([
    prisma.booking.findMany({ where: { contactEmail: email, personalDataErasedAt: null }, select: { id: true, status: true, travelDate: true, referenceNo: true } }),
    prisma.trip.findMany({ where: { contactEmail: email, personalDataErasedAt: null }, select: { id: true } }),
    prisma.inquiry.findMany({ where: { email, personalDataErasedAt: null }, select: { id: true } }),
  ]);
  if (!bookings.length && !trips.length && !inquiries.length) throw ApiError.notFound('Nothing is stored for this email');

  const now0 = today();
  const active = bookings.filter((b) => b.status === 'PENDING' || (b.status === 'CONFIRMED' && b.travelDate >= now0));
  if (active.length) {
    throw ApiError.conflict(`This customer still has an active reservation (${active.map((b) => b.referenceNo).join(', ')}). Cancel or complete it first, then erase their details.`);
  }

  const now = new Date();
  const counts = await prisma.$transaction(async (tx) => ({
    reservations: await eraseBookings(tx, bookings.map((b) => b.id), now),
    trips: await eraseTrips(tx, trips.map((t) => t.id), now),
    inquiries: await eraseInquiries(tx, inquiries.map((i) => i.id), now),
  }));
  // The email itself is not logged: that would keep the very data that was erased.
  await activity.log(req, 'CUSTOMER_DATA_ERASED', 'Booking', null, counts);
  return counts;
}

async function retentionYears() {
  const row = await prisma.websiteSetting.findUnique({ where: { key: 'legal' } });
  const years = Number(row?.value?.retentionYears);
  return Number.isInteger(years) && years >= 1 ? years : DEFAULT_RETENTION_YEARS;
}

/** Erase personal details of reservations, trips and inquiries older than the retention period. */
async function runRetention({ now = new Date() } = {}) {
  const years = await retentionYears();
  const cutoff = new Date(now);
  cutoff.setFullYear(cutoff.getFullYear() - years);

  const [bookings, inquiries] = await Promise.all([
    prisma.booking.findMany({ where: { personalDataErasedAt: null, travelDate: { lt: cutoff } }, select: { id: true }, take: 1000 }),
    prisma.inquiry.findMany({ where: { personalDataErasedAt: null, createdAt: { lt: cutoff } }, select: { id: true }, take: 1000 }),
  ]);
  const counts = await prisma.$transaction(async (tx) => {
    const reservations = await eraseBookings(tx, bookings.map((b) => b.id), now);
    // A trip is erased once none of its reservations still holds personal details.
    const trips = await tx.trip.findMany({ where: { personalDataErasedAt: null, createdAt: { lt: cutoff }, bookings: { none: { personalDataErasedAt: null } } }, select: { id: true } });
    return { reservations, trips: await eraseTrips(tx, trips.map((t) => t.id), now), inquiries: await eraseInquiries(tx, inquiries.map((i) => i.id), now) };
  });
  if (counts.reservations || counts.trips || counts.inquiries) {
    await activity.log(null, 'RETENTION_ERASED', 'Booking', null, { ...counts, olderThanYears: years });
  }
  return counts;
}

/** Runs once a few minutes after start-up, then once a day. */
function start({ everyMs = 24 * 60 * 60 * 1000, firstAfterMs = 5 * 60 * 1000 } = {}) {
  const run = () => runRetention().catch((err) => console.error('[retention] failed:', err.message));
  const first = setTimeout(run, firstAfterMs);
  const timer = setInterval(run, everyMs);
  first.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}

module.exports = { eraseCustomer, runRetention, start, retentionYears, ERASED_NAME, ERASED_EMAIL, DEFAULT_RETENTION_YEARS };
