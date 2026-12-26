/**
 * Review links: the hidden page /review/<key> takes reviews from travelers. Two kinds of key:
 * - the general link: one key the admin copies from Reviews and gives to anyone (for example guests
 *   who did not book with us). They choose the tour. The admin can make a new one at any time, and the
 *   old link stops working. These reviews are marked "from the review link".
 * - a reservation's group link (bookings.review_key, made when the tour is completed): the lead
 *   traveler gets it in the "completed" email and shares it with the group. It accepts one review per
 *   traveler, and the reviews are tied to that reservation.
 * There is no menu link and search engines are told not to list the page. Reviews wait for approval.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { ymdOf } = require('../utils/dates');
const { randomToken, sha256, safeEqualHex } = require('../utils/tokens');
const activity = require('./activityLogService');
const notify = require('./notificationService');
const reviewService = require('./reviewService');

const SETTING = 'review_link'; // not one of the settings the Settings page shows or the public API sends
const visible = { status: 'ACTIVE', destination: { status: 'ACTIVE' }, OR: [{ categoryId: null }, { category: { status: 'ACTIVE' } }] };
const NOT_FOUND = 'This review link no longer works. Please ask us for the new one.';

const current = async () => (await prisma.websiteSetting.findUnique({ where: { key: SETTING } }))?.value ?? null;

async function save(req) {
  const value = { key: randomToken(16), createdAt: new Date().toISOString() };
  await prisma.websiteSetting.upsert({ where: { key: SETTING }, update: { value, updatedById: req.user.id }, create: { key: SETTING, value, updatedById: req.user.id } });
  return value;
}

/** For the admin: the general link's key (made the first time it is asked for). */
async function get(req) {
  const existing = await current();
  const value = existing?.key ? existing : await save(req);
  return { key: value.key, createdAt: value.createdAt };
}

/** A new general link; the old one stops working. */
async function renew(req) {
  const value = await save(req);
  await activity.log(req, 'REVIEW_LINK_RENEWED', 'WebsiteSetting', null);
  return { key: value.key, createdAt: value.createdAt };
}

/** Which link is this? Wrong or old links get the same "not found". */
async function resolve(key) {
  if (typeof key !== 'string') throw ApiError.notFound(NOT_FOUND);
  const general = (await current())?.key;
  if (general && safeEqualHex(sha256(key), sha256(general))) return { mode: 'GENERAL' };
  const booking = await prisma.booking.findUnique({ where: { reviewKey: key }, include: { tourPackage: { select: { id: true, title: true } }, _count: { select: { reviews: true } } } });
  if (!booking || booking.status !== 'COMPLETED' || booking.personalDataErasedAt) throw ApiError.notFound(NOT_FOUND);
  return { mode: 'BOOKING', booking };
}

/** What the review page shows: the tours to choose from, or the group's tour and how many reviewed. */
async function info(key) {
  const link = await resolve(key);
  if (link.mode === 'BOOKING') {
    const b = link.booking;
    return { mode: 'BOOKING', tour: b.tourPackage, travelDate: ymdOf(b.travelDate), travelers: b.numTravelers, reviewed: b._count.reviews };
  }
  const rows = await prisma.tourPackage.findMany({
    where: visible,
    select: { id: true, title: true, kind: true, destination: { select: { name: true } } },
    orderBy: [{ kind: 'asc' }, { title: 'asc' }],
  });
  return { mode: 'GENERAL', tours: rows.map((t) => ({ id: t.id, title: t.title, kind: t.kind, destination: t.destination?.name ?? null })) };
}

async function create(key, data) {
  const link = await resolve(key);
  if (link.mode === 'BOOKING') return reviewService.createForBooking(link.booking, data);
  const tour = data.tourPackageId ? await prisma.tourPackage.findFirst({ where: { id: data.tourPackageId, ...visible }, select: { id: true } }) : null;
  if (!tour) throw ApiError.unprocessable('Choose a tour', [{ field: 'tourPackageId', message: 'Choose the tour you joined' }]);
  const r = await prisma.review.create({
    data: { tourPackageId: tour.id, viaLink: true, reviewerName: data.reviewerName, rating: data.rating, title: data.title || null, comment: data.comment || null },
    include: { tourPackage: { select: { id: true, title: true, slug: true } } },
  });
  notify.notifyStaff({ type: 'SYSTEM', title: 'New review to approve', message: `${r.reviewerName} rated ${r.tourPackage.title} ${r.rating}/5`, link: '/admin/reviews' });
  return s.review(r);
}

module.exports = { get, renew, info, create };
