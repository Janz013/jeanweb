/**
 * Reservations: creation, status machine, cancellation policy, guest tracking.
 * There are no customer accounts: every reservation is a guest reservation, opened later with the
 * reference number + the private link emailed to the contact address.
 * See docs/ARCHITECTURE.md §3. All seat changes happen inside transactions with guarded UPDATEs.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { D } = require('../utils/money');
const { depositDue } = require('../utils/deposit');
const { today, daysBetween } = require('../utils/dates');
const { randomToken, sha256, safeEqualHex } = require('../utils/tokens');
const { generateReferenceNo } = require('../utils/referenceNo');
const emailService = require('./emailService');
const notify = require('./notificationService');
const activity = require('./activityLogService');

/** What the guest sees on their reservation page. */
const OWNER_INCLUDE = {
  tourPackage: { include: { destination: { select: { name: true, slug: true } } } },
  schedule: true,
  guests: { orderBy: [{ isLead: 'desc' }, { id: 'asc' }] },
  payments: { orderBy: { paymentDate: 'asc' } },
  statusHistory: { orderBy: { createdAt: 'asc' } },
  reviews: { select: { id: true } },
  trip: { select: { referenceNo: true } },
};

const ACTIVE_STATUSES = ['PENDING', 'CONFIRMED'];

/** Allowed transitions. Anything not listed is refused. */
const TRANSITIONS = {
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['CANCELLED', 'COMPLETED'],
  REJECTED: [],
  CANCELLED: [],
  COMPLETED: [],
};

const isUniqueOn = (err, column) =>
  err?.code === 'P2002' && String(Array.isArray(err.meta?.target) ? err.meta.target.join(',') : err.meta?.target).includes(column);

// ───────────────────────────── Create ─────────────────────────────

function resolveContact(contact = {}) {
  const c = {
    name: contact.name || '',
    email: (contact.email || '').toLowerCase(),
    phone: contact.phone || '',
  };
  const missing = [];
  if (!c.name) missing.push({ field: 'contact.name', message: 'Full name is required' });
  if (!c.email) missing.push({ field: 'contact.email', message: 'Email is required' });
  if (!c.phone) missing.push({ field: 'contact.phone', message: 'Contact number is required' });
  if (missing.length) throw ApiError.unprocessable('Please complete your contact details', missing);
  return c;
}

/** Same request sent twice (double click, retry): return the first booking instead of a new one. */
async function replayIdempotent(existing, { contactEmail }) {
  if (existing.contactEmail !== contactEmail) throw ApiError.conflict('This reservation request was already used. Please reload the page and try again.');
  // The guest may have lost the first response: issue a fresh link (old one stops working).
  const guestToken = randomToken();
  await prisma.booking.update({ where: { id: existing.id }, data: { guestAccessTokenHash: sha256(guestToken) } });
  const booking = await prisma.booking.findUnique({ where: { id: existing.id }, include: OWNER_INCLUDE });
  return { booking, guestToken, duplicate: true };
}

/**
 * Reserve seats and create one booking inside the caller's transaction (used for a single
 * reservation and for each tour of a trip). Throws if the schedule cannot take the travelers.
 */
async function createInTx(tx, { scheduleId, numTravelers, tourType, vehicleId = null, travelers, contact, specialRequests, meetingPlace = null, guestTokenHash, idempotencyKey = null, tripId = null, referenceNo = null }) {
  const schedule = await tx.tourSchedule.findUnique({
    where: { id: scheduleId },
    include: { tourPackage: { include: { destination: true, category: true } } },
  });
  const pkg = schedule?.tourPackage;
  if (!schedule || !pkg) throw ApiError.notFound('The selected schedule was not found');
  if (pkg.status !== 'ACTIVE' || pkg.destination.status !== 'ACTIVE' || (pkg.category && pkg.category.status !== 'ACTIVE')) {
    throw ApiError.unprocessable('This tour is not available for booking');
  }
  if (schedule.status !== 'OPEN') throw ApiError.conflict('This schedule is no longer open for reservations');
  if (schedule.departureDate <= today()) throw ApiError.conflict('This departure date has already passed. Please choose another date.');

  // Joiners share the tour; private is the group's own vehicle/boat. Default: what the tour offers.
  const type = tourType ?? (pkg.offersJoiners ? 'JOINERS' : 'PRIVATE');
  if (type === 'PRIVATE' && !(pkg.offersPrivate && pkg.privatePrice != null)) throw ApiError.unprocessable('This tour is not offered as a private tour', [{ field: 'tourType', message: 'Choose joiners for this tour' }]);
  if (type === 'JOINERS' && !pkg.offersJoiners) throw ApiError.unprocessable('This tour is only offered as a private tour', [{ field: 'tourType', message: 'Choose private for this tour' }]);

  const n = numTravelers;
  if (n < pkg.minTravelers) throw ApiError.unprocessable(`This tour needs at least ${pkg.minTravelers} traveler(s)`);
  if (n > pkg.maxTravelersPerBooking) throw ApiError.unprocessable(`A single reservation can have at most ${pkg.maxTravelersPerBooking} travelers`);

  // No seat limit: the count is only kept so staff can see how many travelers are booked.
  // The guard only checks the date is still open (staff may close it at any moment).
  const reserved = await tx.$executeRaw`
    UPDATE tour_schedules
       SET reserved_slots = reserved_slots + ${n}, updated_at = NOW(3)
     WHERE id = ${schedule.id} AND status = 'OPEN'`;
  if (reserved === 0) throw ApiError.conflict('This schedule is no longer open for reservations');

  // Prices are always computed here, never taken from the client. A date's special price is for joiners.
  // A private van is one price for the whole van, whatever the number of passengers.
  // A private group picks one of the tour's vehicles when it has any: one price for the whole vehicle.
  const vehicles = type === 'PRIVATE' && Array.isArray(pkg.privateVehicles) ? pkg.privateVehicles : [];
  const vehicle = vehicles.length ? vehicles.find((v) => v.id === vehicleId) : null;
  if (vehicles.length && !vehicle) throw ApiError.unprocessable('Choose a vehicle for your private group', [{ field: 'vehicleId', message: 'Choose a vehicle' }]);
  const unitPrice = D(vehicle ? vehicle.price : type === 'PRIVATE' ? pkg.privatePrice : schedule.priceOverride ?? pkg.price);
  const perVehicle = Boolean(vehicle) || (pkg.kind === 'VAN' && type === 'PRIVATE');
  const totalAmount = perVehicle ? unitPrice : unitPrice.mul(n);

  // A cart's tours share its reference ("BKG-…-ABCDEF-1", "-2"…). A single reservation gets its own,
  // never one already used by a cart (both use the same format).
  let ref = referenceNo;
  while (!ref) {
    const candidate = generateReferenceNo();
    if (!(await tx.trip.findUnique({ where: { referenceNo: candidate }, select: { id: true } }))) ref = candidate;
  }

  return tx.booking.create({
    data: {
      referenceNo: ref,
      tourPackageId: pkg.id,
      scheduleId: schedule.id,
      travelDate: schedule.departureDate,
      numTravelers: n,
      tourType: type,
      unitPrice,
      perVehicle,
      vehicleName: vehicle?.name ?? null,
      totalAmount,
      contactName: contact.name,
      contactEmail: contact.email,
      contactPhone: contact.phone,
      specialRequests: specialRequests || null,
      meetingPlace: meetingPlace || null,
      guestAccessTokenHash: guestTokenHash,
      idempotencyKey,
      tripId,
      // Every route that creates a reservation requires acceptTerms (validators/booking.js).
      termsAcceptedAt: new Date(),
      guests: {
        // Only the lead traveler is required: by default the person who booked.
        create: (travelers?.length ? travelers : [{ fullName: contact.name }]).map((t, i) => ({
          fullName: t.fullName,
          guestType: t.guestType ?? 'ADULT',
          birthDate: t.birthDate ? new Date(`${t.birthDate}T00:00:00.000Z`) : null,
          gender: t.gender || null,
          nationality: t.nationality || null,
          isLead: i === 0,
        })),
      },
      statusHistory: { create: { fromStatus: null, toStatus: 'PENDING', changedById: null, remarks: 'Reservation submitted' } },
    },
    include: OWNER_INCLUDE,
  });
}

async function insertBooking({ input, contact, idempotencyKey, guestTokenHash }) {
  return prisma.$transaction((tx) =>
    createInTx(tx, { scheduleId: input.scheduleId, numTravelers: input.numTravelers, tourType: input.tourType, vehicleId: input.vehicleId || null, travelers: input.travelers, contact, specialRequests: input.specialRequests, meetingPlace: input.meetingPlace, guestTokenHash, idempotencyKey })
  );
}

/**
 * @returns {{ booking, guestToken?: string, duplicate: boolean }}
 */
async function createBooking(input, { idempotencyKey }) {
  if (input.travelers && input.travelers.length > input.numTravelers) {
    throw ApiError.unprocessable('More traveler details than travelers', [{ field: 'travelers', message: `At most ${input.numTravelers} travelers` }]);
  }
  const contact = resolveContact(input.contact);

  const existing = await prisma.booking.findUnique({ where: { idempotencyKey } });
  if (existing) return replayIdempotent(existing, { contactEmail: contact.email });

  const guestToken = randomToken();
  const guestTokenHash = sha256(guestToken);

  let booking;
  for (let attempt = 1; ; attempt++) {
    try {
      booking = await insertBooking({ input, contact, idempotencyKey, guestTokenHash });
      break;
    } catch (err) {
      if (isUniqueOn(err, 'idempotency')) {
        // A concurrent duplicate won the race; our transaction rolled back (seats included).
        const winner = await prisma.booking.findUnique({ where: { idempotencyKey } });
        return replayIdempotent(winner, { contactEmail: contact.email });
      }
      if (isUniqueOn(err, 'reference') && attempt < 5) continue; // extremely rare reference collision
      throw err;
    }
  }

  // After commit: notifications must never roll back a reservation.
  emailService.bookingReceived(booking, { guestToken });
  emailService.adminNewBooking(booking);
  notify.notifyStaff({
    type: 'BOOKING',
    title: 'New reservation',
    message: `${booking.referenceNo}: ${booking.tourPackage.title}, ${booking.numTravelers} traveler(s)`,
    link: `/admin/reservations/${booking.id}`,
  });
  return { booking, guestToken, duplicate: false };
}

// ───────────────────────────── Status machine ─────────────────────────────

/**
 * Move a booking from its current status to `to`. Concurrency-safe: the UPDATE only succeeds if the
 * status is still what we read, so two admins can't both act on the same booking.
 * Releases seats on REJECTED/CANCELLED.
 */
async function transition(bookingId, to, { actorId = null, remarks = null, by = 'staff' } = {}) {
  return prisma.$transaction(async (tx) => {
    const b = await tx.booking.findUnique({ where: { id: bookingId } });
    if (!b) throw ApiError.notFound('Reservation not found');
    if (!TRANSITIONS[b.status].includes(to)) {
      throw ApiError.conflict(`A ${b.status.toLowerCase()} reservation cannot be marked as ${to.toLowerCase()}`);
    }
    if (to === 'COMPLETED' && b.travelDate > today()) throw ApiError.conflict('A reservation can only be completed on or after the travel date');
    if (to === 'CONFIRMED' && b.travelDate < today()) throw ApiError.conflict('The travel date has already passed');
    if (to === 'CONFIRMED' && depositDue(b).gt(0)) {
      throw ApiError.conflict(`Record the 50% deposit first: ₱${depositDue(b).toFixed(2)} more is needed before this reservation can be confirmed`);
    }

    const now = new Date();
    const data = {
      status: to,
      ...(to === 'CONFIRMED' && { confirmedAt: now }),
      // The group's shared review link is made when the tour is completed.
      ...(to === 'COMPLETED' && { completedAt: now, reviewKey: b.reviewKey ?? randomToken(16) }),
      ...(to === 'CANCELLED' && { cancelledAt: now, cancellationReason: remarks || null }),
      ...(to === 'REJECTED' && { cancellationReason: remarks || null }),
    };
    const { count } = await tx.booking.updateMany({ where: { id: b.id, status: b.status }, data });
    if (count === 0) throw ApiError.conflict('This reservation was just updated by someone else. Please reload.');

    if (to === 'REJECTED' || to === 'CANCELLED') {
      await tx.$executeRaw`
        UPDATE tour_schedules SET reserved_slots = GREATEST(reserved_slots - ${b.numTravelers}, 0), updated_at = NOW(3)
         WHERE id = ${b.scheduleId}`;
    }
    await tx.bookingStatusHistory.create({
      data: { bookingId: b.id, fromStatus: b.status, toStatus: to, changedById: actorId, remarks: remarks || (by === 'staff' ? null : `Cancelled by ${by}`) },
    });
    return tx.booking.findUnique({ where: { id: b.id }, include: OWNER_INCLUDE });
  });
}

async function afterStatusChange(booking, { remarks, notifyStaffMessage } = {}) {
  // A partner agency's guest hears from us only when the tour is done, to invite a review.
  if (!booking.partnerAgency || booking.status === 'COMPLETED') {
    // "Completed" asks for reviews: the lead traveler gets the group's review link to share.
    const reviews = booking.status === 'COMPLETED' && booking.reviewKey ? [{ title: booking.tourPackage?.title, key: booking.reviewKey, travelers: booking.numTravelers }] : null;
    emailService.bookingStatusChanged(booking, { remarks, reviews });
  }
  if (notifyStaffMessage) {
    notify.notifyStaff({ type: 'BOOKING', title: 'Reservation cancelled', message: notifyStaffMessage, link: `/admin/reservations/${booking.id}` });
  }
}

/**
 * Staff accept a request (the date works): it stays PENDING, and the customer is asked to pay the 50%
 * deposit. Staff confirm it once the deposit is recorded.
 */
async function accept(bookingId, { actorId = null, remarks = null } = {}) {
  const now = new Date();
  const { count } = await prisma.booking.updateMany({ where: { id: bookingId, status: 'PENDING', acceptedAt: null }, data: { acceptedAt: now } });
  if (count === 0) {
    const b = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!b) throw ApiError.notFound('Reservation not found');
    if (b.status !== 'PENDING') throw ApiError.conflict(`A ${b.status.toLowerCase()} reservation cannot be accepted`);
    throw ApiError.conflict('This reservation was already accepted');
  }
  await prisma.bookingStatusHistory.create({
    data: { bookingId, fromStatus: 'PENDING', toStatus: 'PENDING', changedById: actorId, remarks: ['Accepted: waiting for the 50% deposit', remarks].filter(Boolean).join(' · ') },
  });
  return prisma.booking.findUnique({ where: { id: bookingId }, include: OWNER_INCLUDE });
}

/**
 * A fresh private link for the email that asks for the deposit, so its button opens the reservation
 * page directly (only token hashes are stored). Links in earlier emails stop working. A tour of a cart
 * reservation shares the trip's link.
 */
async function freshLink(b) {
  const token = randomToken();
  const hash = sha256(token);
  if (b.tripId) {
    await prisma.$transaction([
      prisma.trip.update({ where: { id: b.tripId }, data: { guestAccessTokenHash: hash } }),
      prisma.booking.updateMany({ where: { tripId: b.tripId }, data: { guestAccessTokenHash: hash } }),
    ]);
    return { token, tripRef: b.trip?.referenceNo ?? null };
  }
  await prisma.booking.update({ where: { id: b.id }, data: { guestAccessTokenHash: hash } });
  return { token, tripRef: null };
}

/** Staff action from the admin dashboard. */
async function changeStatusByStaff(bookingId, to, { req, remarks }) {
  if (to === 'ACCEPTED') {
    const booking = await accept(bookingId, { actorId: req.user.id, remarks });
    await activity.log(req, 'BOOKING_ACCEPTED', 'Booking', booking.id, { referenceNo: booking.referenceNo, remarks: remarks || undefined });
    emailService.bookingStatusChanged(booking, { remarks, accepted: true, link: await freshLink(booking) });
    return booking;
  }
  if (to === 'REJECTED' && !remarks) throw ApiError.unprocessable('Please give a reason for rejecting', [{ field: 'remarks', message: 'Reason is required' }]);
  const booking = await transition(bookingId, to, { actorId: req.user.id, remarks });
  await activity.log(req, `BOOKING_${to}`, 'Booking', booking.id, { referenceNo: booking.referenceNo, remarks: remarks || undefined });
  afterStatusChange(booking, { remarks });
  return booking;
}

/** Cancellation policy for guests (staff can always cancel active bookings). */
function assertCustomerCanCancel(b) {
  const t = today();
  if (!ACTIVE_STATUSES.includes(b.status)) throw ApiError.conflict(`This reservation is already ${b.status.toLowerCase()}`);
  if (b.travelDate <= t) throw ApiError.conflict('This reservation can no longer be cancelled online. Please contact us.');
  if (b.status === 'CONFIRMED') {
    const cutoff = b.tourPackage.cancellationCutoffDays;
    if (daysBetween(t, b.travelDate) < cutoff) {
      throw ApiError.conflict(`Confirmed reservations can only be cancelled online up to ${cutoff} day(s) before the tour. Please contact us.`);
    }
  }
}

async function cancelByOwner(b, { reason, actorId, by }) {
  assertCustomerCanCancel(b);
  const booking = await transition(b.id, 'CANCELLED', { actorId, remarks: reason || null, by });
  afterStatusChange(booking, {
    remarks: reason,
    notifyStaffMessage: `${booking.referenceNo} was cancelled by the ${by}${reason ? `: ${reason}` : ''}`,
  });
  return booking;
}

// ───────────────────────────── Guests ─────────────────────────────

/** Guest access: reference + token from the emailed link. Same 404 for wrong ref or wrong token. */
async function getByGuestToken(referenceNo, token) {
  const b = await prisma.booking.findFirst({ where: { referenceNo }, include: OWNER_INCLUDE });
  if (!b || !b.guestAccessTokenHash || !token || !safeEqualHex(sha256(token), b.guestAccessTokenHash)) {
    throw ApiError.notFound('Reservation not found, or the link has expired. Request a new link below.');
  }
  return b;
}

async function cancelByGuest(referenceNo, token, reason) {
  const b = await getByGuestToken(referenceNo, token);
  return cancelByOwner(b, { reason, actorId: null, by: 'guest' });
}

/** Pick-up location can be changed by the customer while the reservation is active and the tour is still ahead. */
async function setMeetingPlaceByGuest(referenceNo, token, meetingPlace) {
  const b = await getByGuestToken(referenceNo, token);
  if (!ACTIVE_STATUSES.includes(b.status)) throw ApiError.conflict(`This reservation is already ${b.status.toLowerCase()}`);
  if (b.travelDate <= today()) throw ApiError.conflict('The pick-up location can no longer be changed online. Please contact us.');
  const value = meetingPlace || null;
  if ((b.meetingPlace ?? null) === value) return b;
  const booking = await prisma.booking.update({ where: { id: b.id }, data: { meetingPlace: value }, include: OWNER_INCLUDE });
  notify.notifyStaff({
    type: 'BOOKING',
    title: 'Pick-up location updated',
    message: `${booking.referenceNo}: ${value ? `meet at ${value}` : 'pick-up location removed'}`,
    link: `/admin/reservations/${booking.id}`,
  });
  return booking;
}

/**
 * "Find my reservation". Never reveals whether the booking exists: the caller always gets the
 * same message. If ref + email match, a fresh private link is emailed (old links stop working).
 */
async function requestGuestLink(referenceNo, email) {
  const b = await prisma.booking.findFirst({ where: { referenceNo, contactEmail: email }, include: { tourPackage: true } });
  if (!b) return;
  const token = randomToken();
  await prisma.booking.update({ where: { id: b.id }, data: { guestAccessTokenHash: sha256(token) } });
  emailService.guestTrackingLink(b, token);
}

module.exports = {
  createBooking,
  createInTx,
  resolveContact,
  isUniqueOn,
  transition,
  accept,
  freshLink,
  changeStatusByStaff,
  assertCustomerCanCancel,
  getByGuestToken,
  cancelByGuest,
  setMeetingPlaceByGuest,
  requestGuestLink,
  afterStatusChange,
  OWNER_INCLUDE,
  ACTIVE_STATUSES,
  TRANSITIONS,
};
