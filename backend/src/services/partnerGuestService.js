/**
 * Guests from another agency who join one of our tours without booking on the website. Staff add them so
 * they count on the departure list, and so they can leave a review afterwards. No amounts or payments are
 * tracked for them (the two agencies settle that themselves), and they get no emails except the
 * "Completed" one with the link to review, if staff entered an email address.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { today, addDays, dateOnly, ymdOf } = require('../utils/dates');
const { randomToken, sha256 } = require('../utils/tokens');
const { generateReferenceNo } = require('../utils/referenceNo');
const activity = require('./activityLogService');
const env = require('../config/env');

/** How far back a guest can be added: a tour done recently, so the guest can still review it. */
const PAST_DAYS = 90;

const timesOf = (t) => (Array.isArray(t.dailyDepartureTimes) && t.dailyDepartureTimes.length ? t.dailyDepartureTimes : t.dailyDepartureTime ? [t.dailyDepartureTime] : []);

/**
 * The departure on that date (and time) to add the guest to. A date with no departure gets one that is
 * CLOSED, so adding a partner guest never opens that date for booking on the website. A daily tour
 * already has an open departure at each of its times, so for one the time must be one of them.
 */
async function departureFor(tx, tour, date, time) {
  const times = timesOf(tour);
  if (tour.dailyDepartures && time && times.length && !times.includes(time)) {
    throw ApiError.unprocessable('Choose one of the departure times', [{ field: 'departureTime', message: `This ${tour.kind === 'VAN' ? 'van' : 'tour'} leaves at ${times.join(', ')}` }]);
  }
  const existing = await tx.tourSchedule.findMany({
    where: { tourPackageId: tour.id, departureDate: date, status: { not: 'CANCELLED' } },
    orderBy: [{ departureTime: 'asc' }, { id: 'asc' }],
  });
  const match = time ? existing.find((s) => s.departureTime === time) : existing[0];
  if (match) return match;
  if (time && existing.length && !tour.dailyDepartures) {
    // A dated tour with a departure that day at another time: keep the guest with it rather than add a second departure.
    return existing[0];
  }
  return tx.tourSchedule.create({
    data: {
      tourPackageId: tour.id,
      departureDate: date,
      returnDate: addDays(date, Math.max(0, tour.durationDays - 1)),
      departureTime: time || times[0] || null,
      maxCapacity: Math.max(tour.dailyCapacity ?? 0, 1),
      status: 'CLOSED',
      notes: 'Added for a guest from a partner agency',
    },
  });
}

async function create(data, req) {
  const tour = await prisma.tourPackage.findUnique({ where: { id: data.tourPackageId } });
  if (!tour || tour.status === 'ARCHIVED') throw ApiError.unprocessable('Tour not found', [{ field: 'tourPackageId', message: 'Choose a tour or van transfer' }]);

  const date = dateOnly(data.travelDate);
  if (date < addDays(today(), -PAST_DAYS)) {
    throw ApiError.unprocessable(`The date can be at most ${PAST_DAYS} days ago`, [{ field: 'travelDate', message: `Choose a date within the last ${PAST_DAYS} days or later` }]);
  }
  if (date > addDays(today(), 2 * 366)) throw ApiError.unprocessable('That date is too far ahead', [{ field: 'travelDate', message: 'Choose a date within two years' }]);

  const type = data.tourType ?? (tour.offersJoiners ? 'JOINERS' : 'PRIVATE');
  if (type === 'PRIVATE' && !tour.offersPrivate) throw ApiError.unprocessable('This tour is not offered as a private tour', [{ field: 'tourType', message: 'Choose joiners for this tour' }]);
  if (type === 'JOINERS' && !tour.offersJoiners) throw ApiError.unprocessable('This tour is only offered as a private tour', [{ field: 'tourType', message: 'Choose private for this tour' }]);

  const n = data.numTravelers;
  const contact = data.contact;
  const booking = await prisma.$transaction(async (tx) => {
    const schedule = await departureFor(tx, tour, date, data.departureTime || null);
    // The count only shows staff how many travelers there are; there is no seat limit.
    await tx.tourSchedule.update({ where: { id: schedule.id }, data: { reservedSlots: { increment: n } } });
    let ref = null;
    while (!ref) {
      const candidate = generateReferenceNo();
      const used = (await tx.trip.findUnique({ where: { referenceNo: candidate }, select: { id: true } })) || (await tx.booking.findUnique({ where: { referenceNo: candidate }, select: { id: true } }));
      if (!used) ref = candidate;
    }
    return tx.booking.create({
      data: {
        referenceNo: ref,
        tourPackageId: tour.id,
        scheduleId: schedule.id,
        travelDate: date,
        numTravelers: n,
        tourType: type,
        perVehicle: tour.kind === 'VAN' && type === 'PRIVATE',
        unitPrice: 0,
        totalAmount: 0,
        partnerAgency: data.partnerAgency,
        status: 'CONFIRMED',
        confirmedAt: new Date(),
        contactName: contact.name,
        contactEmail: contact.email ? contact.email.toLowerCase() : null,
        contactPhone: contact.phone || '',
        meetingPlace: data.meetingPlace || null,
        adminNotes: data.adminNotes || null,
        // Nobody holds a link yet: staff make one when the guest is ready to review.
        guestAccessTokenHash: sha256(randomToken()),
        guests: { create: [{ fullName: contact.name, guestType: 'ADULT', isLead: true }] },
        statusHistory: { create: { fromStatus: null, toStatus: 'CONFIRMED', changedById: req.user.id, remarks: `Added by staff: guest of ${data.partnerAgency}` } },
      },
    });
  });
  await activity.log(req, 'PARTNER_GUEST_ADDED', 'Booking', booking.id, { referenceNo: booking.referenceNo, partnerAgency: data.partnerAgency, travelDate: ymdOf(date) });
  return { id: booking.id, referenceNo: booking.referenceNo };
}

/** Agencies used before, for the form's suggestions. */
async function agencies() {
  const rows = await prisma.booking.groupBy({ by: ['partnerAgency'], where: { partnerAgency: { not: null } }, _max: { createdAt: true }, orderBy: { _max: { createdAt: 'desc' } }, take: 50 });
  return rows.map((r) => r.partnerAgency);
}

/**
 * The group's shared review link, for staff to send by chat (WhatsApp, Messenger). Works for any
 * completed reservation until every traveler has reviewed. It is the same link every time.
 */
async function reviewLink(bookingId, req) {
  const b = await prisma.booking.findUnique({ where: { id: bookingId }, include: { _count: { select: { reviews: true } } } });
  if (!b) throw ApiError.notFound('Reservation not found');
  if (b.status !== 'COMPLETED') throw ApiError.conflict('Mark the reservation completed first: guests can review after the tour');
  if (b._count.reviews >= b.numTravelers) throw ApiError.conflict(b.numTravelers === 1 ? 'This guest already left a review' : `All ${b.numTravelers} travelers already left a review`);
  if (b.personalDataErasedAt) throw ApiError.conflict('This reservation’s details were erased');
  let key = b.reviewKey;
  if (!key) {
    key = randomToken(16);
    await prisma.booking.update({ where: { id: b.id }, data: { reviewKey: key } });
  }
  await activity.log(req, 'REVIEW_LINK_CREATED', 'Booking', b.id, { referenceNo: b.referenceNo });
  return { url: `${env.CLIENT_URL}/review/${encodeURIComponent(key)}`, reviews: b._count.reviews, travelers: b.numTravelers };
}

module.exports = { create, agencies, reviewLink, PAST_DAYS };
