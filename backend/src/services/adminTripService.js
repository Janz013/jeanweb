/**
 * Cart reservations for staff: several tours reserved together under ONE reference
 * (OIP-261222-ABCDEF, its tours OIP-261222-ABCDEF-1, -2…). Staff confirm, reject, cancel or complete
 * the whole reservation at once, record one payment for it and print one slip. Each tour stays its own
 * line (own departure, manifest row, balance), so a single tour can still be handled on its own page.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { today } = require('../utils/dates');
const { depositOf, depositDue } = require('../utils/deposit');
const bookings = require('./bookingService');
const payments = require('./paymentService');
const adminBookings = require('./adminBookingService');
const activity = require('./activityLogService');
const emailService = require('./emailService');

const INCLUDE = { bookings: { include: adminBookings.DETAIL_INCLUDE, orderBy: [{ travelDate: 'asc' }, { id: 'asc' }] } };
const CLOSED = ['REJECTED', 'CANCELLED'];

async function getRaw(id) {
  const t = await prisma.trip.findUnique({ where: { id }, include: INCLUDE });
  if (!t) throw ApiError.notFound('Reservation not found');
  return t;
}

/** Status of the whole reservation: shared by every tour, or the one that still needs attention. */
function overallStatus(list) {
  const statuses = list.map((b) => b.status);
  if (statuses.every((x) => x === statuses[0])) return statuses[0];
  for (const x of ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED']) if (statuses.includes(x)) return x;
  return statuses[0];
}

/** Totals over the tours still going ahead (rejected or cancelled tours owe nothing). */
function summary(t) {
  const active = t.bookings.filter((b) => !CLOSED.includes(b.status));
  const total = active.reduce((sum, b) => sum + Number(b.totalAmount), 0);
  const paid = t.bookings.reduce((sum, b) => sum + Number(b.amountPaid), 0);
  const balance = active.reduce((sum, b) => sum + Math.max(0, Number(b.totalAmount) - Number(b.amountPaid)), 0);
  const pay = t.bookings.map((b) => b.paymentStatus);
  const paymentStatus = pay.every((x) => x === pay[0]) ? pay[0] : balance <= 0 && total > 0 ? 'PAID' : paid > 0 ? 'PARTIALLY_PAID' : 'UNPAID';
  return {
    status: overallStatus(t.bookings),
    paymentStatus,
    totalAmount: total.toFixed(2),
    amountPaid: paid.toFixed(2),
    balance: balance.toFixed(2),
    depositAmount: active.reduce((sum, b) => sum + Number(depositOf(b.totalAmount)), 0).toFixed(2),
    depositDue: active.reduce((sum, b) => sum + Number(depositDue(b)), 0).toFixed(2),
    accepted: active.some((b) => b.acceptedAt || b.status !== 'PENDING'),
    travelers: active.reduce((n, b) => n + b.numTravelers, 0),
  };
}

function serialize(t) {
  return {
    id: t.id,
    referenceNo: t.referenceNo,
    contactName: t.contactName,
    contactEmail: t.contactEmail,
    contactPhone: t.contactPhone,
    createdAt: t.createdAt,
    termsAcceptedAt: t.termsAcceptedAt,
    personalDataErasedAt: t.personalDataErasedAt,
    ...summary(t),
    bookings: t.bookings.map((b) => s.booking(b, { admin: true })),
  };
}

const get = async (id) => serialize(await getRaw(id));

/** Can this tour move to `to` today? Same rules as a single reservation (bookingService.transition). */
function canMove(b, to) {
  if (to === 'ACCEPTED') return b.status === 'PENDING' && !b.acceptedAt;
  if (to === 'CONFIRMED' && depositDue(b).gt(0)) return false;
  if (!bookings.TRANSITIONS[b.status].includes(to)) return false;
  if (to === 'COMPLETED' && b.travelDate > today()) return false;
  if (to === 'CONFIRMED' && b.travelDate < today()) return false;
  return true;
}

/**
 * Confirm, reject, cancel or complete every tour of the reservation that can take that step
 * (e.g. "Complete" only completes tours whose date has come). One email to the customer.
 */
async function changeStatus(id, to, { req, remarks }) {
  if (to === 'REJECTED' && !remarks) throw ApiError.unprocessable('Please give a reason for rejecting', [{ field: 'remarks', message: 'Reason is required' }]);
  const t = await getRaw(id);
  const eligible = t.bookings.filter((b) => canMove(b, to));
  if (!eligible.length) {
    const waiting = to === 'CONFIRMED' && t.bookings.some((b) => b.status === 'PENDING' && depositDue(b).gt(0));
    throw ApiError.conflict(waiting ? 'Record the 50% deposit first: no tour in this reservation has its deposit paid yet' : `No tour in this reservation can be marked as ${to.toLowerCase()} now`);
  }
  const changed = [];
  for (const b of eligible) {
    try {
      changed.push(to === 'ACCEPTED' ? await bookings.accept(b.id, { actorId: req.user.id, remarks }) : await bookings.transition(b.id, to, { actorId: req.user.id, remarks }));
    } catch (err) {
      // Someone changed this tour meanwhile: leave it, report what was done.
      if (!(err instanceof ApiError)) throw err;
    }
  }
  if (!changed.length) throw ApiError.conflict('This reservation was just updated by someone else. Please reload.');
  await activity.log(req, `BOOKING_${to}`, 'Trip', t.id, { referenceNo: t.referenceNo, tours: changed.map((b) => b.referenceNo), remarks: remarks || undefined });
  const fresh = await getRaw(id);
  // Accepting asks for the deposit: that email carries a fresh private link to the reservation page.
  // Completing asks for reviews with each tour's shared group review link instead.
  const link = to === 'ACCEPTED' ? await bookings.freshLink({ ...fresh.bookings[0], tripId: t.id, trip: { referenceNo: t.referenceNo } }) : null;
  emailService.tripStatusChanged(fresh, { status: to, remarks, changed: fresh.bookings.filter((b) => changed.some((c) => c.id === b.id)), link });
  return { trip: serialize(fresh), changed: changed.length, skipped: t.bookings.length - changed.length };
}

/** One payment for the whole reservation, split over its tours. */
async function recordPayment(id, data, req) {
  const result = await payments.recordForTrip(id, data, req);
  const fresh = await getRaw(id);
  emailService.tripPaymentRecorded(fresh, { amount: result.amount, method: result.method });
  return { trip: serialize(fresh), parts: result.parts };
}

async function printSlip(id, res) {
  const t = await getRaw(id);
  return adminBookings.printTripSlip(t, summary(t), res);
}

module.exports = { get, changeStatus, recordPayment, printSlip, summary };
