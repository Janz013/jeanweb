/**
 * What happens to a reservation after it is made:
 * - the customer says "I've paid" (staff then check and record the payment),
 * - the customer asks to cancel after the online-cancellation cutoff (staff decide),
 * - staff set a pick-up time.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { D } = require('../utils/money');
const { today } = require('../utils/dates');
const bookings = require('./bookingService');
const emailService = require('./emailService');
const notify = require('./notificationService');
const activity = require('./activityLogService');
const adminBookings = require('./adminBookingService');
const proofs = require('./paymentProofService');

const { ACTIVE_STATUSES, OWNER_INCLUDE } = bookings;

function assertActive(b) {
  if (!ACTIVE_STATUSES.includes(b.status)) throw ApiError.conflict(`This reservation is already ${b.status.toLowerCase()}`);
}

// ───────────────────────────── Customer ─────────────────────────────

/**
 * "I've paid": the customer tells us about a payment made on Wise, GCash, bank, etc., with the payment
 * reference, a screenshot of the payment, or both. The screenshot is kept privately for staff to check
 * (see paymentProofService) and deleted once the payment is recorded or the claim dismissed.
 */
async function claimPayment(referenceNo, token, { reference, amount, note, proof = null }) {
  const b = await bookings.getByGuestToken(referenceNo, token);
  if (['REJECTED', 'CANCELLED'].includes(b.status)) throw ApiError.conflict(`This reservation is already ${b.status.toLowerCase()}`);
  if (b.partnerAgency) throw ApiError.conflict('Please settle the payment with the agency you booked with');
  const balance = D(b.totalAmount).sub(D(b.amountPaid));
  if (balance.lte(0)) throw ApiError.conflict('This reservation is already fully paid');
  if (amount != null && D(amount).gt(balance)) {
    throw ApiError.unprocessable(`Amount is more than the balance of ₱${balance.toFixed(2)}`, [{ field: 'amount', message: `Max ₱${balance.toFixed(2)}` }]);
  }
  // Changing the details later keeps the screenshot already sent.
  const oldProof = b.paymentClaimedAt ? b.paymentClaimProof : null;
  if (!reference && !proof && !oldProof) {
    throw ApiError.unprocessable('Enter the payment reference or add a screenshot of your payment', [{ field: 'reference', message: 'Enter the reference, or add a screenshot below' }]);
  }
  const newProof = proof ? await proofs.save(proof) : null;
  let booking;
  try {
    booking = await prisma.booking.update({
      where: { id: b.id },
      data: { paymentClaimReference: reference || null, paymentClaimAmount: amount ?? null, paymentClaimNote: note || null, paymentClaimedAt: new Date(), paymentClaimProof: newProof ?? oldProof },
      include: OWNER_INCLUDE,
    });
  } catch (err) {
    if (newProof) proofs.remove(newProof);
    throw err;
  }
  // A new screenshot replaces the earlier one; a leftover from an old, handled claim goes too.
  if (newProof || (b.paymentClaimProof && !oldProof)) proofs.removeAll([b.paymentClaimProof]);
  const what = [amount != null && `₱${D(amount).toFixed(2)}`, reference && `reference ${reference}`, newProof && 'screenshot added'].filter(Boolean).join(', ') || 'details updated';
  notify.notifyStaff({ type: 'PAYMENT', title: 'Customer says they paid', message: `${booking.referenceNo}: ${what}`, link: `/admin/reservations/${booking.id}` });
  emailService.adminPaymentClaim(booking);
  return booking;
}

/** Staff: the customer's screenshot of the payment, if they sent one. */
async function paymentProof(id) {
  const b = await prisma.booking.findUnique({ where: { id }, select: { referenceNo: true, paymentClaimedAt: true, paymentClaimProof: true } });
  if (!b) throw ApiError.notFound('Reservation not found');
  if (!b.paymentClaimedAt || !b.paymentClaimProof) throw ApiError.notFound('No screenshot was sent for this reservation');
  return { ...(await proofs.read(b.paymentClaimProof)), referenceNo: b.referenceNo };
}

/** After the cutoff a customer cannot cancel online, but can ask. Before it, they should just cancel. */
async function requestCancellation(referenceNo, token, reason) {
  const b = await bookings.getByGuestToken(referenceNo, token);
  assertActive(b);
  if (b.travelDate < today()) throw ApiError.conflict('This tour has already taken place. Please contact us.');
  let canCancelOnline = true;
  try {
    bookings.assertCustomerCanCancel(b);
  } catch {
    canCancelOnline = false;
  }
  if (canCancelOnline) throw ApiError.conflict('You can still cancel this reservation yourself on this page.');
  if (b.cancelRequestedAt) return b;
  const booking = await prisma.booking.update({
    where: { id: b.id },
    data: { cancelRequestedAt: new Date(), cancelRequestReason: reason || null },
    include: OWNER_INCLUDE,
  });
  notify.notifyStaff({
    type: 'BOOKING',
    title: 'Cancellation requested',
    message: `${booking.referenceNo} asks to cancel${reason ? `: ${reason}` : ''}`,
    link: `/admin/reservations/${booking.id}`,
  });
  return booking;
}

// ───────────────────────────── Staff ─────────────────────────────

async function load(id) {
  const b = await prisma.booking.findUnique({ where: { id }, include: OWNER_INCLUDE });
  if (!b) throw ApiError.notFound('Reservation not found');
  return b;
}

async function setPickupTime(id, pickupTime, req) {
  const b = await load(id);
  await prisma.booking.update({ where: { id }, data: { pickupTime: pickupTime || null } });
  await activity.log(req, 'BOOKING_PICKUP_TIME_UPDATED', 'Booking', id, { referenceNo: b.referenceNo, pickupTime: pickupTime || null });
  return adminBookings.get(id);
}

/** Staff looked at the "I've paid" note and there is nothing to record (or they recorded it another way). */
async function dismissPaymentClaim(id, req) {
  const b = await load(id);
  if (!b.paymentClaimedAt) return adminBookings.get(id);
  await prisma.booking.update({ where: { id }, data: { paymentClaimReference: null, paymentClaimAmount: null, paymentClaimNote: null, paymentClaimedAt: null, paymentClaimProof: null } });
  proofs.removeAll([b.paymentClaimProof]);
  await activity.log(req, 'PAYMENT_CLAIM_DISMISSED', 'Booking', id, { referenceNo: b.referenceNo, reference: b.paymentClaimReference });
  return adminBookings.get(id);
}

/** Approve (cancels the reservation) or decline (keeps it, tells the customer why). */
async function resolveCancelRequest(id, { approve, remarks }, req) {
  const b = await load(id);
  if (!b.cancelRequestedAt) throw ApiError.conflict('There is no cancellation request on this reservation');
  if (approve) {
    await prisma.booking.update({ where: { id }, data: { cancelRequestedAt: null } });
    await bookings.changeStatusByStaff(id, 'CANCELLED', { req, remarks: remarks || b.cancelRequestReason || 'Cancelled at the customer’s request' });
  } else {
    const booking = await prisma.booking.update({ where: { id }, data: { cancelRequestedAt: null, cancelRequestReason: null }, include: OWNER_INCLUDE });
    await activity.log(req, 'CANCEL_REQUEST_DECLINED', 'Booking', id, { referenceNo: b.referenceNo });
    emailService.cancelRequestDeclined(booking, { remarks });
  }
  return adminBookings.get(id);
}

module.exports = { claimPayment, paymentProof, requestCancellation, setPickupTime, dismissPaymentClaim, resolveCancelRequest };
