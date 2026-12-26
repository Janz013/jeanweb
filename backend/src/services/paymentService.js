/**
 * Manual payments: money received (or refunded) OUTSIDE the website, recorded by staff.
 * - Customers have no write access to any of this.
 * - Records are never deleted; wrong entries are voided (ADMIN only) with a reason.
 * - bookings.amount_paid / payment_status are recomputed in the same transaction as every change,
 *   with the booking row locked (SELECT … FOR UPDATE) so concurrent entries can't overshoot.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { D, ZERO } = require('../utils/money');
const { depositOf } = require('../utils/deposit');
const { today, dateOnly } = require('../utils/dates');
const { paginate, pageMeta } = require('../utils/pagination');
const activity = require('./activityLogService');
const emailService = require('./emailService');
const proofs = require('./paymentProofService');

const PAYMENT_INCLUDE = {
  recordedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  updatedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  voidedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  booking: { select: { id: true, referenceNo: true, contactName: true } },
};

/** Net received = Σ PAYMENT − Σ REFUND over non-voided rows (optionally excluding one row). */
function netOf(rows, excludeId) {
  let paid = ZERO;
  let refunded = ZERO;
  for (const r of rows) {
    if (r.voidedAt || r.id === excludeId) continue;
    if (r.type === 'PAYMENT') paid = paid.add(r.amount);
    else refunded = refunded.add(r.amount);
  }
  return { paid, refunded, net: paid.sub(refunded) };
}

function statusFor(total, { refunded, net }) {
  if (refunded.gt(0) && net.lte(0)) return 'REFUNDED';
  if (net.gte(total)) return 'PAID';
  if (net.gt(0)) return 'PARTIALLY_PAID';
  return 'UNPAID';
}

/** Lock the booking row and load its payments. */
async function lockBooking(tx, bookingId) {
  const locked = await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
  if (!locked.length) throw ApiError.notFound('Reservation not found');
  return tx.booking.findUnique({ where: { id: bookingId }, include: { payments: true } });
}

async function recompute(tx, bookingId) {
  const b = await tx.booking.findUnique({ where: { id: bookingId }, include: { payments: true } });
  const sums = netOf(b.payments);
  const amountPaid = sums.net.lt(0) ? ZERO : sums.net;
  return tx.booking.update({
    where: { id: bookingId },
    data: { amountPaid, paymentStatus: statusFor(D(b.totalAmount), sums) },
    include: { tourPackage: true },
  });
}

function assertAmounts(booking, { type, amount }, excludeId) {
  const { net } = netOf(booking.payments, excludeId);
  const total = D(booking.totalAmount);
  const amt = D(amount);
  if (amt.lte(0)) throw ApiError.unprocessable('Amount must be more than zero', [{ field: 'amount', message: 'Must be more than 0' }]);
  if (type === 'PAYMENT') {
    const outstanding = total.sub(net);
    if (amt.gt(outstanding)) {
      throw ApiError.unprocessable(`Amount is more than the outstanding balance of ₱${outstanding.toFixed(2)}`, [{ field: 'amount', message: `Max ₱${outstanding.toFixed(2)}` }]);
    }
  } else if (amt.gt(net)) {
    throw ApiError.unprocessable(`A refund cannot be more than the ₱${net.toFixed(2)} received`, [{ field: 'amount', message: `Max ₱${net.toFixed(2)}` }]);
  }
}

function assertPaymentDate(ymd) {
  const d = dateOnly(ymd);
  if (!d) throw ApiError.unprocessable('Invalid payment date', [{ field: 'paymentDate', message: 'Invalid date' }]);
  if (d > today()) throw ApiError.unprocessable('Payment date cannot be in the future', [{ field: 'paymentDate', message: 'Cannot be in the future' }]);
  return d;
}

function afterChange(booking, payment) {
  emailService.paymentRecorded(booking, payment);
}

async function record(bookingId, data, req) {
  const paymentDate = assertPaymentDate(data.paymentDate);
  const handledProofs = [];
  const { payment, booking } = await prisma.$transaction(async (tx) => {
    const b = await lockBooking(tx, bookingId);
    if (b.partnerAgency) throw ApiError.conflict('Payments are not tracked for guests from a partner agency');
    if (data.type === 'PAYMENT' && ['REJECTED', 'CANCELLED'].includes(b.status)) {
      throw ApiError.conflict(`Cannot record a payment on a ${b.status.toLowerCase()} reservation. Record a refund instead if needed.`);
    }
    assertAmounts(b, data);
    const p = await tx.manualPayment.create({
      data: {
        bookingId,
        type: data.type,
        amount: data.amount,
        method: data.method,
        paymentDate,
        transactionReference: data.transactionReference || null,
        notes: data.notes || null,
        recordedById: req.user.id,
      },
      include: PAYMENT_INCLUDE,
    });
    // The customer's "I've paid" note has now been handled.
    if (data.type === 'PAYMENT' && b.paymentClaimedAt) {
      await tx.booking.update({ where: { id: bookingId }, data: { paymentClaimReference: null, paymentClaimAmount: null, paymentClaimNote: null, paymentClaimedAt: null, paymentClaimProof: null } });
      handledProofs.push(b.paymentClaimProof);
    }
    return { payment: p, booking: await recompute(tx, bookingId) };
  });
  proofs.removeAll(handledProofs); // the screenshot has done its job
  await activity.log(req, data.type === 'REFUND' ? 'REFUND_RECORDED' : 'PAYMENT_RECORDED', 'ManualPayment', payment.id, {
    referenceNo: booking.referenceNo, amount: data.amount, method: data.method, paymentStatus: booking.paymentStatus,
  });
  afterChange(booking, payment);
  return { payment: s.payment(payment, { includeInternal: true }), booking: { id: booking.id, referenceNo: booking.referenceNo, amountPaid: booking.amountPaid.toFixed(2), paymentStatus: booking.paymentStatus } };
}

async function update(paymentId, data, req) {
  const existing = await prisma.manualPayment.findUnique({ where: { id: paymentId } });
  if (!existing) throw ApiError.notFound('Payment record not found');
  if (existing.voidedAt) throw ApiError.conflict('A voided payment cannot be edited');
  const patch = {};
  for (const k of ['amount', 'method', 'transactionReference', 'notes']) if (data[k] !== undefined) patch[k] = data[k] || (k === 'amount' || k === 'method' ? data[k] : null);
  if (data.paymentDate) patch.paymentDate = assertPaymentDate(data.paymentDate);

  const { payment, booking } = await prisma.$transaction(async (tx) => {
    const b = await lockBooking(tx, existing.bookingId);
    if (patch.amount !== undefined) {
      assertAmounts(b, { type: existing.type, amount: patch.amount }, existing.id);
      // Lowering a payment must not leave more refunded than received (same rule as voiding).
      if (existing.type === 'PAYMENT' && netOf(b.payments, existing.id).net.add(D(patch.amount)).lt(0)) {
        throw ApiError.unprocessable('This would leave more refunded than received. Change the refund first.', [{ field: 'amount', message: 'Lower than the amount already refunded' }]);
      }
    }
    const p = await tx.manualPayment.update({ where: { id: paymentId }, data: { ...patch, updatedById: req.user.id }, include: PAYMENT_INCLUDE });
    return { payment: p, booking: await recompute(tx, existing.bookingId) };
  });
  await activity.log(req, 'PAYMENT_UPDATED', 'ManualPayment', paymentId, {
    referenceNo: booking.referenceNo,
    before: { amount: existing.amount.toFixed(2), method: existing.method, paymentDate: existing.paymentDate, transactionReference: existing.transactionReference },
    after: patch,
  });
  return { payment: s.payment(payment, { includeInternal: true }), booking: { id: booking.id, referenceNo: booking.referenceNo, amountPaid: booking.amountPaid.toFixed(2), paymentStatus: booking.paymentStatus } };
}

/** ADMIN only. Keeps the row (audit trail) but excludes it from every total. */
async function voidPayment(paymentId, reason, req) {
  const existing = await prisma.manualPayment.findUnique({ where: { id: paymentId } });
  if (!existing) throw ApiError.notFound('Payment record not found');
  if (existing.voidedAt) throw ApiError.conflict('This payment is already voided');
  const { payment, booking } = await prisma.$transaction(async (tx) => {
    const b = await lockBooking(tx, existing.bookingId);
    if (existing.type === 'PAYMENT' && netOf(b.payments, existing.id).net.lt(0)) {
      throw ApiError.conflict('Voiding this payment would leave more refunded than received. Void the related refund first.');
    }
    const p = await tx.manualPayment.update({
      where: { id: paymentId },
      data: { voidedAt: new Date(), voidedById: req.user.id, voidReason: reason },
      include: PAYMENT_INCLUDE,
    });
    return { payment: p, booking: await recompute(tx, existing.bookingId) };
  });
  await activity.log(req, 'PAYMENT_VOIDED', 'ManualPayment', paymentId, { referenceNo: booking.referenceNo, amount: existing.amount.toFixed(2), reason });
  return { payment: s.payment(payment, { includeInternal: true }), booking: { id: booking.id, referenceNo: booking.referenceNo, amountPaid: booking.amountPaid.toFixed(2), paymentStatus: booking.paymentStatus } };
}

function listWhere(q) {
  return {
    ...(!q.includeVoided && { voidedAt: null }),
    ...(q.bookingId && { bookingId: q.bookingId }),
    ...(q.reference && { booking: { referenceNo: { contains: q.reference } } }),
    ...(q.method && { method: q.method }),
    ...(q.type && { type: q.type }),
    ...(q.recordedById && { recordedById: q.recordedById }),
    ...((q.from || q.to) && { paymentDate: { ...(q.from && { gte: dateOnly(q.from) }), ...(q.to && { lte: dateOnly(q.to) }) } }),
  };
}

async function list(q) {
  const pg = paginate(q, 25);
  const where = listWhere(q);
  const sumWhere = { ...where, voidedAt: null };
  const [rows, total, paid, refunded] = await Promise.all([
    prisma.manualPayment.findMany({ where, include: PAYMENT_INCLUDE, orderBy: [{ paymentDate: 'desc' }, { id: 'desc' }], skip: pg.skip, take: pg.take }),
    prisma.manualPayment.count({ where }),
    prisma.manualPayment.aggregate({ where: { ...sumWhere, type: 'PAYMENT' }, _sum: { amount: true } }),
    prisma.manualPayment.aggregate({ where: { ...sumWhere, type: 'REFUND' }, _sum: { amount: true } }),
  ]);
  const totalPaid = D(paid._sum.amount);
  const totalRefunded = D(refunded._sum.amount);
  return {
    items: rows.map((p) => s.payment(p, { includeInternal: true })),
    meta: { ...pageMeta(pg, total), totals: { payments: totalPaid.toFixed(2), refunds: totalRefunded.toFixed(2), net: totalPaid.sub(totalRefunded).toFixed(2) } },
  };
}

/** Reservations that still owe money (excludes rejected/cancelled). */
async function outstanding(q) {
  const pg = paginate(q, 25);
  const where = {
    status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED'] },
    amountPaid: { lt: prisma.booking.fields.totalAmount },
    ...(q.tourPackageId && { tourPackageId: q.tourPackageId }),
    ...((q.from || q.to) && { travelDate: { ...(q.from && { gte: dateOnly(q.from) }), ...(q.to && { lte: dateOnly(q.to) }) } }),
  };
  const [rows, total] = await Promise.all([
    prisma.booking.findMany({ where, include: { tourPackage: { select: { id: true, title: true, slug: true } } }, orderBy: [{ travelDate: 'asc' }], skip: pg.skip, take: pg.take }),
    prisma.booking.count({ where }),
  ]);
  return { items: rows.map((b) => s.booking(b, { admin: true })), meta: pageMeta(pg, total) };
}

/**
 * One payment for a whole cart reservation (several tours, one reference). It is split over the tours
 * that are still active: first each tour's 50% deposit (so every tour can be confirmed), then the
 * balances, earliest travel date first. Every tour keeps its own payment rows, so balances, receipts
 * and reports stay per tour. Refunds are recorded per tour.
 */
async function recordForTrip(tripId, data, req) {
  if (data.type === 'REFUND') throw ApiError.unprocessable('Record a refund on the tour it is for', [{ field: 'type', message: 'Refunds are recorded per tour' }]);
  const paymentDate = assertPaymentDate(data.paymentDate);
  const amount = D(data.amount);
  if (amount.lte(0)) throw ApiError.unprocessable('Amount must be more than zero', [{ field: 'amount', message: 'Must be more than 0' }]);

  const handledProofs = [];
  const { trip, rows } = await prisma.$transaction(async (tx) => {
    const t = await tx.trip.findUnique({ where: { id: tripId }, select: { id: true, referenceNo: true } });
    if (!t) throw ApiError.notFound('Reservation not found');
    await tx.$queryRaw`SELECT id FROM bookings WHERE trip_id = ${tripId} ORDER BY id FOR UPDATE`;
    const bookings = await tx.booking.findMany({ where: { tripId }, include: { payments: true }, orderBy: [{ travelDate: 'asc' }, { id: 'asc' }] });
    const open = bookings
      .filter((b) => !['REJECTED', 'CANCELLED'].includes(b.status))
      .map((b) => {
        const net = netOf(b.payments).net;
        const deposit = depositOf(b.totalAmount).sub(net);
        return { b, due: D(b.totalAmount).sub(net), deposit: deposit.gt(0) ? deposit : ZERO };
      })
      .filter((x) => x.due.gt(0));
    const due = open.reduce((sum, x) => sum.add(x.due), ZERO);
    if (amount.gt(due)) {
      throw ApiError.unprocessable(`Amount is more than the outstanding balance of ₱${due.toFixed(2)}`, [{ field: 'amount', message: `Max ₱${due.toFixed(2)}` }]);
    }
    // Deposits first, then the rest of each balance.
    let left = amount;
    const parts = new Map(open.map((x) => [x.b.id, ZERO]));
    for (const pass of ['deposit', 'due']) {
      for (const x of open) {
        if (left.lte(0)) break;
        const room = x[pass].sub(parts.get(x.b.id));
        if (room.lte(0)) continue;
        const part = left.gt(room) ? room : left;
        parts.set(x.b.id, parts.get(x.b.id).add(part));
        left = left.sub(part);
      }
    }
    const paid = open.filter((x) => parts.get(x.b.id).gt(0));
    const split = paid.length > 1;
    const notes = [data.notes, split ? `Part of one ₱${amount.toFixed(2)} payment for ${t.referenceNo}` : null].filter(Boolean).join(' · ').slice(0, 500) || null;
    const created = [];
    for (const { b } of paid) {
      const part = parts.get(b.id);
      const p = await tx.manualPayment.create({
        data: { bookingId: b.id, type: 'PAYMENT', amount: part, method: data.method, paymentDate, transactionReference: data.transactionReference || null, notes, recordedById: req.user.id },
      });
      if (b.paymentClaimedAt) {
        await tx.booking.update({ where: { id: b.id }, data: { paymentClaimReference: null, paymentClaimAmount: null, paymentClaimNote: null, paymentClaimedAt: null, paymentClaimProof: null } });
        handledProofs.push(b.paymentClaimProof);
      }
      await recompute(tx, b.id);
      created.push({ payment: p, referenceNo: b.referenceNo });
    }
    return { trip: t, rows: created };
  });
  proofs.removeAll(handledProofs);
  await activity.log(req, 'PAYMENT_RECORDED', 'Trip', trip.id, {
    referenceNo: trip.referenceNo, amount: amount.toFixed(2), method: data.method, split: rows.map((r) => ({ referenceNo: r.referenceNo, amount: r.payment.amount.toFixed(2) })),
  });
  return { trip, amount: amount.toFixed(2), method: data.method, parts: rows.length };
}

module.exports = { record, recordForTrip, update, voidPayment, list, outstanding, recompute, netOf, statusFor };
