/**
 * Reviews: from completed bookings (guest with their private link), plus testimonials an admin
 * enters (e.g. from Facebook). New guest reviews start PENDING until approved.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { paginate, pageMeta } = require('../utils/pagination');
const activity = require('./activityLogService');
const notify = require('./notificationService');
const bookingService = require('./bookingService');

const include = { tourPackage: { select: { id: true, title: true, slug: true } }, booking: { select: { referenceNo: true } } };

/**
 * A review of a completed reservation, from its page or from the group's shared review link.
 * Each traveler may review once: a reservation for 10 accepts up to 10 reviews.
 */
async function createForBooking(booking, data) {
  if (booking.status !== 'COMPLETED') throw ApiError.conflict('You can review a tour after it is completed');
  const r = await prisma.$transaction(async (tx) => {
    // One at a time per reservation, so the last free place cannot be taken twice.
    await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${booking.id} FOR UPDATE`;
    const count = await tx.review.count({ where: { bookingId: booking.id } });
    if (count >= booking.numTravelers) {
      throw ApiError.conflict(booking.numTravelers === 1 ? 'You already reviewed this reservation' : `All ${booking.numTravelers} travelers of this reservation have already left a review. Thank you!`);
    }
    return tx.review.create({
    data: {
      bookingId: booking.id,
      tourPackageId: booking.tourPackageId,
      customerId: booking.customerId,
      reviewerName: data.reviewerName || booking.contactName,
      rating: data.rating,
      title: data.title || null,
      comment: data.comment || null,
    },
    include,
    });
  });
  notify.notifyStaff({ type: 'SYSTEM', title: 'New review to approve', message: `${r.reviewerName} rated ${r.tourPackage?.title ?? 'a tour'} ${r.rating}/5`, link: '/admin/reviews' });
  return s.review(r);
}

async function createByGuest(referenceNo, token, data) {
  const b = await bookingService.getByGuestToken(referenceNo, token);
  return createForBooking(b, data);
}

async function list(q) {
  const pg = paginate(q, 20);
  const where = {
    ...(q.status && { status: q.status }),
    ...(q.tourPackageId && { tourPackageId: q.tourPackageId }),
    ...(q.featured !== undefined && { isFeatured: q.featured }),
    ...(q.source === 'ADMIN' && { bookingId: null, viaLink: false }),
    ...(q.source === 'LINK' && { viaLink: true }),
    ...(q.source === 'BOOKING' && { bookingId: { not: null } }),
  };
  const [rows, total] = await Promise.all([
    prisma.review.findMany({ where, include, orderBy: { createdAt: 'desc' }, skip: pg.skip, take: pg.take }),
    prisma.review.count({ where }),
  ]);
  return { items: rows.map((r) => s.review(r, { admin: true })), meta: pageMeta(pg, total) };
}

/** Admin-entered testimonial (no booking). Approved immediately. */
async function createTestimonial(data, req) {
  if (data.tourPackageId && !(await prisma.tourPackage.findUnique({ where: { id: data.tourPackageId } }))) {
    throw ApiError.unprocessable('Tour package not found', [{ field: 'tourPackageId', message: 'Choose an existing tour' }]);
  }
  const r = await prisma.review.create({
    data: {
      reviewerName: data.reviewerName,
      rating: data.rating,
      title: data.title || null,
      comment: data.comment || null,
      tourPackageId: data.tourPackageId || null,
      status: 'APPROVED',
      isFeatured: data.isFeatured ?? true,
    },
    include,
  });
  await activity.log(req, 'TESTIMONIAL_CREATED', 'Review', r.id, { reviewerName: r.reviewerName });
  return s.review(r, { admin: true });
}

async function moderate(id, data, req) {
  const r = await prisma.review.findUnique({ where: { id } });
  if (!r) throw ApiError.notFound('Review not found');
  const patch = {};
  for (const k of ['status', 'isFeatured', 'adminReply']) if (data[k] !== undefined) patch[k] = data[k];
  // Admin-entered testimonials can also be edited (not what travelers wrote).
  if (!r.bookingId && !r.viaLink) for (const k of ['reviewerName', 'rating', 'title', 'comment']) if (data[k] !== undefined) patch[k] = data[k];
  if (patch.isFeatured && (patch.status ?? r.status) !== 'APPROVED') throw ApiError.conflict('Only approved reviews can be featured');
  const updated = await prisma.review.update({ where: { id }, data: patch, include });
  await activity.log(req, 'REVIEW_UPDATED', 'Review', id, patch);
  return s.review(updated, { admin: true });
}

/**
 * Admin-entered testimonials and reviews from the secret link (not tied to a reservation) can be
 * deleted; reviews of a reservation are hidden instead.
 */
async function remove(id, req) {
  const r = await prisma.review.findUnique({ where: { id } });
  if (!r) throw ApiError.notFound('Review not found');
  if (r.bookingId) throw ApiError.conflict('Customer reviews cannot be deleted. Hide it instead.');
  await prisma.review.delete({ where: { id } });
  await activity.log(req, r.viaLink ? 'REVIEW_DELETED' : 'TESTIMONIAL_DELETED', 'Review', id, { reviewerName: r.reviewerName });
}

module.exports = { createForBooking, createByGuest, list, createTestimonial, moderate, remove };
