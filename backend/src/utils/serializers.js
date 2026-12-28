/**
 * Response shapes. Everything leaving the API goes through one of these, so secrets
 * (password/token hashes, admin notes, idempotency keys) can't leak by accident.
 */
const { money } = require('./money');
const { depositOf, depositDue } = require('./deposit');
const { ymdOf } = require('./dates');

const fullName = (u) => (u ? `${u.firstName} ${u.lastName}`.trim() : null);

function user(u) {
  if (!u) return null;
  return {
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName,
    fullName: fullName(u),
    email: u.email,
    phone: u.phone,
    avatarUrl: u.avatarUrl,
    role: u.role?.name ?? null,
    status: u.status,
    lastLoginAt: u.lastLoginAt ?? null,
    createdAt: u.createdAt,
  };
}

const userRef = (u) => (u ? { id: u.id, name: fullName(u), email: u.email } : null);

/** A departure as customers see it: no capacity or seat counts. */
function publicSchedule(s) {
  if (!s) return null;
  return {
    id: s.id,
    tourPackageId: s.tourPackageId,
    departureDate: ymdOf(s.departureDate),
    returnDate: ymdOf(s.returnDate),
    departureTime: s.departureTime,
    status: s.status,
  };
}

/** A departure for staff. There is no seat limit: reservedSlots is just how many travelers are booked. */
function schedule(s, { includeInternal = false } = {}) {
  if (!s) return null;
  return {
    id: s.id,
    tourPackageId: s.tourPackageId,
    departureDate: ymdOf(s.departureDate),
    returnDate: ymdOf(s.returnDate),
    departureTime: s.departureTime,
    reservedSlots: s.reservedSlots,
    priceOverride: money(s.priceOverride),
    status: s.status,
    notes: s.notes,
    ...(includeInternal && { auto: Boolean(s.auto), createdAt: s.createdAt, updatedAt: s.updatedAt }),
    ...(s.tourPackage && { tourPackage: { id: s.tourPackage.id, title: s.tourPackage.title, slug: s.tourPackage.slug, ...(s.tourPackage.coverImageUrl && { coverImageUrl: s.tourPackage.coverImageUrl }) } }),
    ...(s._count && { bookingCount: s._count.bookings }),
  };
}

function image(i) {
  return {
    id: i.id,
    url: i.url,
    publicId: i.publicId,
    altText: i.altText,
    caption: i.caption,
    showInGallery: i.showInGallery,
    sortOrder: i.sortOrder,
  };
}

function destination(d, { includeInternal = false } = {}) {
  if (!d) return null;
  return {
    id: d.id,
    name: d.name,
    slug: d.slug,
    country: d.country,
    region: d.region,
    city: d.city,
    shortDescription: d.shortDescription,
    description: d.description,
    coverImageUrl: d.coverImageUrl,
    isFeatured: d.isFeatured,
    ...(includeInternal && { status: d.status, coverPublicId: d.coverPublicId, createdAt: d.createdAt, updatedAt: d.updatedAt }),
    ...(d.images && { images: d.images.map(image) }),
    ...(d._count && { packageCount: d._count.packages }),
  };
}

function category(c) {
  return { id: c.id, name: c.name, slug: c.slug, description: c.description, status: c.status, ...(c._count && { packageCount: c._count.packages }) };
}

function tourCard(t) {
  return {
    id: t.id,
    title: t.title,
    slug: t.slug,
    kind: t.kind ?? 'TOUR',
    shortDescription: t.shortDescription,
    price: money(t.price),
    offersJoiners: t.offersJoiners ?? true,
    offersPrivate: Boolean(t.offersPrivate && t.privatePrice != null),
    privatePrice: t.privatePrice != null ? money(t.privatePrice) : null,
    // Private groups choose one of these, each one price for the whole vehicle.
    privateVehicles: Array.isArray(t.privateVehicles) ? t.privateVehicles.map((v) => ({ id: v.id, name: v.name, price: money(v.price) })) : [],
    durationDays: t.durationDays,
    durationNights: t.durationNights,
    routeFrom: t.routeFrom ?? null,
    travelTime: t.travelTime ?? null,
    coverImageUrl: t.coverImageUrl ?? t.images?.[0]?.url ?? null,
    isFeatured: t.isFeatured,
    status: t.status,
    destination: t.destination ? { id: t.destination.id, name: t.destination.name, slug: t.destination.slug } : undefined,
    category: t.category ? { id: t.category.id, name: t.category.name, slug: t.category.slug } : undefined,
    ...(t.nextDeparture !== undefined && { nextDeparture: t.nextDeparture }),
    ...(t.departureTimes !== undefined && { departureTimes: t.departureTimes }),
    ...(t.rating !== undefined && { rating: t.rating }),
  };
}

function tourDetail(t, { includeInternal = false } = {}) {
  return {
    ...tourCard(t),
    description: t.description,
    travelRequirements: t.travelRequirements,
    whatToBring: t.whatToBring ?? null,
    faqs: Array.isArray(t.faqs) ? t.faqs : [],
    minTravelers: t.minTravelers,
    maxTravelersPerBooking: t.maxTravelersPerBooking,
    meetingPoint: t.meetingPoint,
    cancellationCutoffDays: t.cancellationCutoffDays,
    images: (t.images ?? []).map(image),
    inclusions: (t.inclusions ?? []).map((x) => x.item),
    exclusions: (t.exclusions ?? []).map((x) => x.item),
    itinerary: (t.itineraries ?? []).map((d) => ({
      dayNumber: d.dayNumber,
      time: d.startTime ?? null,
      title: d.title,
      description: d.description,
      meals: d.meals,
      accommodation: d.accommodation,
    })),
    ...(includeInternal && {
      coverPublicId: t.coverPublicId,
      dailyDepartures: t.dailyDepartures,
      dailyDepartureTime: t.dailyDepartureTime,
      dailyDepartureTimes: Array.isArray(t.dailyDepartureTimes) ? t.dailyDepartureTimes : [],
      bookAheadDays: t.bookAheadDays,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }),
  };
}

function payment(p, { includeInternal = false } = {}) {
  return {
    id: p.id,
    type: p.type,
    amount: money(p.amount),
    method: p.method,
    paymentDate: ymdOf(p.paymentDate),
    transactionReference: p.transactionReference,
    createdAt: p.createdAt,
    isVoided: Boolean(p.voidedAt),
    ...(includeInternal && {
      bookingId: p.bookingId,
      notes: p.notes,
      recordedBy: userRef(p.recordedBy),
      updatedBy: userRef(p.updatedBy),
      updatedAt: p.updatedAt,
      voidedAt: p.voidedAt,
      voidedBy: userRef(p.voidedBy),
      voidReason: p.voidReason,
      ...(p.booking && { booking: { id: p.booking.id, referenceNo: p.booking.referenceNo, contactName: p.booking.contactName } }),
    }),
  };
}

function guest(g) {
  return {
    id: g.id,
    fullName: g.fullName,
    guestType: g.guestType,
    birthDate: ymdOf(g.birthDate),
    gender: g.gender,
    nationality: g.nationality,
    isLead: g.isLead,
  };
}

/**
 * Booking as seen by the guest who made it, or by staff (`admin: true`).
 */
function booking(b, { admin = false } = {}) {
  const outstanding = b.totalAmount != null ? Number(b.totalAmount) - Number(b.amountPaid ?? 0) : null;
  return {
    id: b.id,
    referenceNo: b.referenceNo,
    status: b.status,
    paymentStatus: b.paymentStatus,
    travelDate: ymdOf(b.travelDate),
    numTravelers: b.numTravelers,
    tourType: b.tourType ?? 'JOINERS',
    perVehicle: Boolean(b.perVehicle),
    vehicleName: b.vehicleName ?? null,
    unitPrice: money(b.unitPrice),
    totalAmount: money(b.totalAmount),
    amountPaid: money(b.amountPaid),
    balance: outstanding === null ? null : money(Math.max(0, outstanding)),
    // 50% before confirming; the rest is paid in person on the tour day.
    depositAmount: b.totalAmount != null ? money(depositOf(b.totalAmount)) : null,
    depositDue: b.totalAmount != null ? money(depositDue(b)) : null,
    acceptedAt: b.acceptedAt ?? null,
    partnerAgency: b.partnerAgency ?? null,
    contactName: b.contactName,
    contactEmail: b.contactEmail,
    contactPhone: b.contactPhone,
    specialRequests: b.specialRequests,
    meetingPlace: b.meetingPlace ?? null,
    pickupTime: b.pickupTime ?? null,
    paymentClaim: b.paymentClaimedAt ? { reference: b.paymentClaimReference, amount: b.paymentClaimAmount != null ? money(b.paymentClaimAmount) : null, note: b.paymentClaimNote, claimedAt: b.paymentClaimedAt, hasProof: Boolean(b.paymentClaimProof) } : null,
    cancelRequest: b.cancelRequestedAt ? { requestedAt: b.cancelRequestedAt, reason: b.cancelRequestReason } : null,
    cancellationReason: b.cancellationReason,
    confirmedAt: b.confirmedAt,
    cancelledAt: b.cancelledAt,
    completedAt: b.completedAt,
    createdAt: b.createdAt,
    ...(b.tourPackage && {
      tourPackage: {
        id: b.tourPackage.id,
        title: b.tourPackage.title,
        slug: b.tourPackage.slug,
        kind: b.tourPackage.kind ?? 'TOUR',
        routeFrom: b.tourPackage.routeFrom ?? null,
        coverImageUrl: b.tourPackage.coverImageUrl,
        durationDays: b.tourPackage.durationDays,
        meetingPoint: b.tourPackage.meetingPoint,
        cancellationCutoffDays: b.tourPackage.cancellationCutoffDays,
        ...(b.tourPackage.destination && { destination: { name: b.tourPackage.destination.name, slug: b.tourPackage.destination.slug } }),
      },
    }),
    ...(b.schedule && { schedule: { id: b.schedule.id, departureDate: ymdOf(b.schedule.departureDate), departureTime: b.schedule.departureTime, status: b.schedule.status } }),
    ...(b.guests && { travelers: b.guests.map(guest) }),
    ...(b.payments && { payments: b.payments.filter((p) => admin || !p.voidedAt).map((p) => payment(p, { includeInternal: admin })) }),
    ...(b.statusHistory && {
      statusHistory: b.statusHistory.map((h) => ({
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        remarks: h.remarks,
        createdAt: h.createdAt,
        ...(admin && { changedBy: userRef(h.changedBy) }),
      })),
    }),
    // The group's shared review link (/review/<key>) once the tour is completed: one review per traveler.
    ...(b.reviews !== undefined && { hasReview: b.reviews.length > 0, reviewCount: b.reviews.length, reviewKey: b.status === 'COMPLETED' ? (b.reviewKey ?? null) : null }),
    ...(b.trip !== undefined && { trip: b.trip ? { referenceNo: b.trip.referenceNo, ...(admin && { id: b.trip.id, tours: b.trip._count?.bookings }) } : null }),
    ...(admin && {
      adminNotes: b.adminNotes,
      reminders: { trip: b.tripReminderSentAt ?? null, payment: b.paymentReminderSentAt ?? null },
      termsAcceptedAt: b.termsAcceptedAt ?? null,
      personalDataErasedAt: b.personalDataErasedAt ?? null,
      updatedAt: b.updatedAt,
    }),
  };
}

function review(r, { admin = false } = {}) {
  return {
    id: r.id,
    reviewerName: r.reviewerName,
    rating: r.rating,
    title: r.title,
    comment: r.comment,
    adminReply: r.adminReply,
    createdAt: r.createdAt,
    ...(r.tourPackage && { tourPackage: { id: r.tourPackage.id, title: r.tourPackage.title, slug: r.tourPackage.slug } }),
    ...(admin && {
      status: r.status,
      isFeatured: r.isFeatured,
      bookingId: r.bookingId,
      bookingReference: r.booking?.referenceNo ?? null,
      customerId: r.customerId,
      source: r.bookingId ? 'BOOKING' : r.viaLink ? 'LINK' : 'ADMIN',
    }),
  };
}

function notification(n) {
  return { id: n.id, type: n.type, title: n.title, message: n.message, link: n.link, readAt: n.readAt, createdAt: n.createdAt };
}

/** Several reservations sent together. Never includes the token hash or idempotency key. */
function trip(t) {
  const bookings = (t.bookings ?? []).map((b) => booking(b));
  return {
    referenceNo: t.referenceNo,
    contactName: t.contactName,
    contactEmail: t.contactEmail,
    contactPhone: t.contactPhone,
    createdAt: t.createdAt,
    totalAmount: money(bookings.reduce((sum, b) => sum + Number(b.totalAmount), 0)),
    bookings,
  };
}

function inquiry(i) {
  return {
    id: i.id,
    name: i.name,
    email: i.email,
    phone: i.phone,
    subject: i.subject,
    message: i.message,
    status: i.status,
    response: i.response,
    respondedAt: i.respondedAt,
    archivedAt: i.archivedAt,
    isArchived: Boolean(i.archivedAt),
    assignedTo: userRef(i.assignedTo),
    ...(i.replies && { replies: i.replies.map((r) => ({ id: r.id, body: r.body, createdAt: r.createdAt, sentBy: r.sentBy ? fullName(r.sentBy) : null })) }),
    userId: i.userId,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt,
  };
}

module.exports = {
  trip,
  fullName,
  user,
  userRef,
  schedule,
  publicSchedule,
  image,
  destination,
  category,
  tourCard,
  tourDetail,
  payment,
  guest,
  booking,
  review,
  notification,
  inquiry,
};
