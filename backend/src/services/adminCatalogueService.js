/**
 * Admin management of destinations, categories, tour packages and their images.
 * Rule: anything referenced by bookings is ARCHIVED, never deleted.
 */
const { Prisma } = require('@prisma/client');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { paginate, pageMeta } = require('../utils/pagination');
const { uniqueSlug } = require('../utils/slugify');
const upload = require('./uploadService');
const activity = require('./activityLogService');
const { randomToken } = require('../utils/tokens');

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));
/** Destination fields; a blank country (sent as null or '') falls back to the column default. */
const destFields = (data) => {
  const out = pick(data, DEST_FIELDS);
  if ('country' in out && !out.country) out.country = 'Philippines';
  return out;
};

// ─────────────────────────────── Destinations ───────────────────────────────

const DEST_FIELDS = ['name', 'country', 'region', 'city', 'shortDescription', 'description', 'isFeatured', 'status'];

async function listDestinations(q) {
  const pg = paginate(q, 20);
  const where = {
    ...(q.status ? { status: q.status } : {}),
    ...(q.q && { OR: [{ name: { contains: q.q } }, { city: { contains: q.q } }, { region: { contains: q.q } }] }),
  };
  const [rows, total] = await Promise.all([
    prisma.destination.findMany({ where, include: { _count: { select: { packages: true } } }, orderBy: { name: 'asc' }, skip: pg.skip, take: pg.take }),
    prisma.destination.count({ where }),
  ]);
  return { items: rows.map((d) => s.destination(d, { includeInternal: true })), meta: pageMeta(pg, total) };
}

async function getDestination(id) {
  const d = await prisma.destination.findUnique({ where: { id }, include: { images: { orderBy: { sortOrder: 'asc' } }, _count: { select: { packages: true } } } });
  if (!d) throw ApiError.notFound('Destination not found');
  return s.destination(d, { includeInternal: true });
}

async function createDestination(data, req) {
  const d = await prisma.destination.create({ data: { ...destFields(data), slug: await uniqueSlug(prisma.destination, data.name) } });
  await activity.log(req, 'DESTINATION_CREATED', 'Destination', d.id, { name: d.name });
  return getDestination(d.id);
}

async function updateDestination(id, data, req) {
  const current = await prisma.destination.findUnique({ where: { id } });
  if (!current) throw ApiError.notFound('Destination not found');
  const patch = destFields(data);
  if (data.name && data.name !== current.name) patch.slug = await uniqueSlug(prisma.destination, data.name, id);
  await prisma.destination.update({ where: { id }, data: patch });
  await activity.log(req, data.status && data.status !== current.status ? `DESTINATION_${data.status}` : 'DESTINATION_UPDATED', 'Destination', id, patch);
  return getDestination(id);
}

/** Delete only when nothing uses it; otherwise archive. */
async function deleteDestination(id, req) {
  const d = await prisma.destination.findUnique({ where: { id }, include: { images: true, _count: { select: { packages: true } } } });
  if (!d) throw ApiError.notFound('Destination not found');
  if (d._count.packages > 0) throw ApiError.conflict('This destination has tour packages. Archive it instead of deleting.');
  await prisma.destination.delete({ where: { id } });
  await Promise.all([upload.deleteImage(d.coverPublicId), ...d.images.map((i) => upload.deleteImage(i.publicId))]);
  await activity.log(req, 'DESTINATION_DELETED', 'Destination', id, { name: d.name });
}

async function setDestinationCover(id, file, req) {
  const d = await prisma.destination.findUnique({ where: { id } });
  if (!d) throw ApiError.notFound('Destination not found');
  const img = await upload.uploadImage(file, 'destinations');
  await prisma.destination.update({ where: { id }, data: { coverImageUrl: img.url, coverPublicId: img.publicId } });
  await upload.deleteImage(d.coverPublicId);
  await activity.log(req, 'DESTINATION_COVER_UPDATED', 'Destination', id);
  return getDestination(id);
}

// ─────────────────────────────── Categories ───────────────────────────────

async function listCategories() {
  const rows = await prisma.tourCategory.findMany({ include: { _count: { select: { packages: true } } }, orderBy: { name: 'asc' } });
  return rows.map(s.category);
}

async function createCategory(data, req) {
  const c = await prisma.tourCategory.create({ data: { ...pick(data, ['name', 'description', 'status']), slug: await uniqueSlug(prisma.tourCategory, data.name) } });
  await activity.log(req, 'CATEGORY_CREATED', 'TourCategory', c.id, { name: c.name });
  return s.category(c);
}

async function updateCategory(id, data, req) {
  const current = await prisma.tourCategory.findUnique({ where: { id } });
  if (!current) throw ApiError.notFound('Category not found');
  const patch = pick(data, ['name', 'description', 'status']);
  if (data.name && data.name !== current.name) patch.slug = await uniqueSlug(prisma.tourCategory, data.name, id);
  const c = await prisma.tourCategory.update({ where: { id }, data: patch });
  await activity.log(req, 'CATEGORY_UPDATED', 'TourCategory', id, patch);
  return s.category(c);
}

async function deleteCategory(id, req) {
  const c = await prisma.tourCategory.findUnique({ where: { id }, include: { _count: { select: { packages: true } } } });
  if (!c) throw ApiError.notFound('Category not found');
  if (c._count.packages > 0) throw ApiError.conflict('This category has tour packages. Archive it instead of deleting.');
  await prisma.tourCategory.delete({ where: { id } });
  await activity.log(req, 'CATEGORY_DELETED', 'TourCategory', id, { name: c.name });
}

// ─────────────────────────────── Tour packages ───────────────────────────────

const TOUR_FIELDS = [
  'title', 'shortDescription', 'description', 'travelRequirements', 'price', 'durationDays', 'durationNights',
  'minTravelers', 'maxTravelersPerBooking', 'meetingPoint', 'cancellationCutoffDays', 'isFeatured', 'status',
  'destinationId', 'categoryId', 'whatToBring', 'faqs',
  'dailyDepartures', 'dailyDepartureTime', 'bookAheadDays', 'dailyCapacity',
  'offersJoiners', 'offersPrivate', 'privatePrice', 'privateVehicles',
  'kind', 'routeFrom', 'travelTime', 'dailyDepartureTimes',
];

/** Prisma needs DbNull (not null) to empty a JSON column. */
function tourData(data) {
  const out = pick(data, TOUR_FIELDS);
  if ('faqs' in out && (!out.faqs || !out.faqs.length)) out.faqs = Prisma.DbNull;
  else if (out.faqs) out.faqs = out.faqs.map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }));
  if ('privateVehicles' in out && !out.privateVehicles?.length) out.privateVehicles = Prisma.DbNull;
  if ('dailyDepartureTimes' in out) {
    const times = [...new Set(out.dailyDepartureTimes ?? [])].sort();
    out.dailyDepartureTimes = times.length ? times : Prisma.DbNull;
  }
  return out;
}

const FULL_TOUR_INCLUDE = {
  destination: { select: { id: true, name: true, slug: true, status: true } },
  category: { select: { id: true, name: true, slug: true, status: true } },
  images: { orderBy: { sortOrder: 'asc' } },
  inclusions: { orderBy: { sortOrder: 'asc' } },
  exclusions: { orderBy: { sortOrder: 'asc' } },
  itineraries: { orderBy: { dayNumber: 'asc' } },
  _count: { select: { bookings: true, schedules: true } },
};

async function listTours(q) {
  const pg = paginate(q, 20);
  const where = {
    ...(q.status && { status: q.status }),
    ...(q.destinationId && { destinationId: q.destinationId }),
    ...(q.categoryId && { categoryId: q.categoryId }),
    ...(q.kind && { kind: q.kind }),
    ...(q.q && { title: { contains: q.q } }),
  };
  const [rows, total] = await Promise.all([
    prisma.tourPackage.findMany({
      where,
      include: { destination: { select: { id: true, name: true, slug: true } }, category: { select: { id: true, name: true, slug: true } }, images: { take: 1, orderBy: { sortOrder: 'asc' } }, _count: { select: { bookings: true, schedules: true } } },
      orderBy: { updatedAt: 'desc' },
      skip: pg.skip,
      take: pg.take,
    }),
    prisma.tourPackage.count({ where }),
  ]);
  return { items: rows.map((t) => ({ ...s.tourCard(t), bookingCount: t._count.bookings, scheduleCount: t._count.schedules, updatedAt: t.updatedAt })), meta: pageMeta(pg, total) };
}

async function getTour(id) {
  const t = await prisma.tourPackage.findUnique({ where: { id }, include: FULL_TOUR_INCLUDE });
  if (!t) throw ApiError.notFound('Tour package not found');
  return { ...s.tourDetail(t, { includeInternal: true }), destinationId: t.destinationId, categoryId: t.categoryId, bookingCount: t._count.bookings, scheduleCount: t._count.schedules };
}

async function assertRefs({ destinationId, categoryId }) {
  if (destinationId && !(await prisma.destination.findUnique({ where: { id: destinationId } }))) {
    throw ApiError.unprocessable('Destination not found', [{ field: 'destinationId', message: 'Choose an existing destination' }]);
  }
  if (categoryId && !(await prisma.tourCategory.findUnique({ where: { id: categoryId } }))) {
    throw ApiError.unprocessable('Category not found', [{ field: 'categoryId', message: 'Choose an existing category' }]);
  }
}

/** Replace inclusions/exclusions/itinerary when provided (they're fully owned by the package). */
async function writeLists(tx, tourPackageId, data) {
  if (data.inclusions) {
    await tx.tourInclusion.deleteMany({ where: { tourPackageId } });
    if (data.inclusions.length) await tx.tourInclusion.createMany({ data: data.inclusions.map((item, i) => ({ tourPackageId, item, sortOrder: i })) });
  }
  if (data.exclusions) {
    await tx.tourExclusion.deleteMany({ where: { tourPackageId } });
    if (data.exclusions.length) await tx.tourExclusion.createMany({ data: data.exclusions.map((item, i) => ({ tourPackageId, item, sortOrder: i })) });
  }
  if (data.itinerary) {
    await tx.tourItinerary.deleteMany({ where: { tourPackageId } });
    if (data.itinerary.length) {
      await tx.tourItinerary.createMany({
        data: data.itinerary.map((d, i) => ({ tourPackageId, dayNumber: d.dayNumber ?? i + 1, startTime: d.time || null, title: d.title, description: d.description || null, meals: d.meals || null, accommodation: d.accommodation || null })),
      });
    }
  }
}

/**
 * Joiners and/or private: at least one, and private needs its own per-person price.
 * A private-only tour's `price` follows the private price, so tour cards and price sorting stay right.
 */
function applyTourTypes(data, current = {}) {
  const joiners = data.offersJoiners ?? current.offersJoiners ?? true;
  const priv = data.offersPrivate ?? current.offersPrivate ?? false;
  // Vehicles keep their id (bookings point at it); new ones get one.
  if (data.privateVehicles !== undefined) {
    data.privateVehicles = (data.privateVehicles ?? []).map((v) => ({ id: v.id || randomToken(6), name: v.name.trim(), price: Number(v.price).toFixed(2) }));
  }
  const vehicles = data.privateVehicles !== undefined ? data.privateVehicles : Array.isArray(current.privateVehicles) ? current.privateVehicles : [];
  if (new Set(vehicles.map((v) => v.name.toLowerCase())).size < vehicles.length) throw ApiError.unprocessable('Each vehicle needs a different name', [{ field: 'privateVehicles', message: 'Two vehicles have the same name' }]);
  // With vehicles, the private price is the cheapest vehicle ("from" on the tour cards).
  if (priv && vehicles.length) data.privatePrice = vehicles.reduce((min, v) => (Number(v.price) < Number(min) ? v.price : min), vehicles[0].price);
  const privatePrice = data.privatePrice !== undefined ? data.privatePrice : current.privatePrice ?? null;
  if (!joiners && !priv) throw ApiError.unprocessable('Offer this tour to joiners, as private, or both', [{ field: 'offersJoiners', message: 'Choose at least one' }]);
  const van = (data.kind ?? current.kind) === 'VAN';
  if (priv && privatePrice == null) throw ApiError.unprocessable(van ? 'Enter the private van price' : 'Enter the private tour price per person', [{ field: 'privatePrice', message: van ? 'Required for a private van' : 'Required for private tours' }]);
  if (!joiners) data.price = String(privatePrice);
}

/**
 * Tour or van transfer. A van has no tour category and lasts one day; a tour must have a category.
 * Several daily departure times are for vans; a tour keeps its single pick-up time.
 */
function applyKind(data, current = {}) {
  const kind = data.kind ?? current.kind ?? 'TOUR';
  if (kind === 'VAN') {
    data.categoryId = null;
    data.durationDays = 1;
    data.durationNights = 0;
    data.itinerary = data.itinerary ? [] : undefined;
    return;
  }
  const categoryId = data.categoryId !== undefined ? data.categoryId : current.categoryId;
  if (!categoryId) throw ApiError.unprocessable('Choose a category', [{ field: 'categoryId', message: 'Choose a category' }]);
  if (data.kind === 'TOUR' && current.kind === 'VAN') data.dailyDepartureTimes = [];
  if (data.dailyDepartureTimes?.length) throw ApiError.unprocessable('Only van transfers can leave several times a day', [{ field: 'dailyDepartureTimes', message: 'Use one pick-up time for a tour' }]);
  delete data.routeFrom;
  delete data.travelTime;
}

function assertTravelerRange(minT, maxT) {
  if (minT !== undefined && maxT !== undefined && minT > maxT) {
    throw ApiError.unprocessable('Minimum travelers cannot be more than the maximum', [{ field: 'minTravelers', message: 'Must be ≤ max travelers per booking' }]);
  }
}

/** Keep a daily tour's automatic departures in step with its settings. The tour itself is already saved. */
async function syncDaily(id) {
  try {
    await require('./dailyDepartureService').afterTourSaved(id);
  } catch (err) {
    console.error('[daily-departures] could not update departures for tour', id, err.message);
  }
}

async function createTour(data, req) {
  applyKind(data);
  await assertRefs(data);
  assertTravelerRange(data.minTravelers, data.maxTravelersPerBooking);
  applyTourTypes(data);
  const slug = await uniqueSlug(prisma.tourPackage, data.title);
  const t = await prisma.$transaction(async (tx) => {
    const created = await tx.tourPackage.create({ data: { ...tourData(data), slug } });
    await writeLists(tx, created.id, data);
    return created;
  });
  await activity.log(req, 'TOUR_CREATED', 'TourPackage', t.id, { title: t.title, price: data.price });
  await syncDaily(t.id);
  return getTour(t.id);
}

async function updateTour(id, data, req) {
  const current = await prisma.tourPackage.findUnique({ where: { id } });
  if (!current) throw ApiError.notFound('Tour package not found');
  applyKind(data, current);
  await assertRefs(data);
  assertTravelerRange(data.minTravelers ?? current.minTravelers, data.maxTravelersPerBooking ?? current.maxTravelersPerBooking);
  applyTourTypes(data, current);
  const patch = tourData(data);
  if (data.title && data.title !== current.title) patch.slug = await uniqueSlug(prisma.tourPackage, data.title, id);
  await prisma.$transaction(async (tx) => {
    await tx.tourPackage.update({ where: { id }, data: patch });
    await writeLists(tx, id, data);
  });
  const changes = { ...patch, ...(data.inclusions && { inclusions: data.inclusions.length }), ...(data.exclusions && { exclusions: data.exclusions.length }), ...(data.itinerary && { itineraryDays: data.itinerary.length }) };
  if (patch.price && current.price.toFixed(2) !== patch.price) changes.previousPrice = current.price.toFixed(2);
  await activity.log(req, data.status && data.status !== current.status ? `TOUR_${data.status}` : 'TOUR_UPDATED', 'TourPackage', id, changes);
  await syncDaily(id);
  return getTour(id);
}

/** Delete only if never booked (its unbooked schedules go with it); otherwise archive. */
async function deleteTour(id, req) {
  const t = await prisma.tourPackage.findUnique({ where: { id }, include: { images: true, _count: { select: { bookings: true } } } });
  if (!t) throw ApiError.notFound('Tour package not found');
  if (t._count.bookings > 0) throw ApiError.conflict('This tour has reservations. Archive it instead of deleting so the booking history is kept.');
  if (await prisma.review.count({ where: { tourPackageId: id } })) throw ApiError.conflict('This tour has reviews. Archive it instead of deleting.');
  await prisma.$transaction([prisma.tourSchedule.deleteMany({ where: { tourPackageId: id } }), prisma.tourPackage.delete({ where: { id } })]);
  await Promise.all([upload.deleteImage(t.coverPublicId), ...t.images.map((i) => upload.deleteImage(i.publicId))]);
  await activity.log(req, 'TOUR_DELETED', 'TourPackage', id, { title: t.title });
}

async function setTourCover(id, file, req) {
  const t = await prisma.tourPackage.findUnique({ where: { id } });
  if (!t) throw ApiError.notFound('Tour package not found');
  const img = await upload.uploadImage(file, 'tours');
  await prisma.tourPackage.update({ where: { id }, data: { coverImageUrl: img.url, coverPublicId: img.publicId } });
  await upload.deleteImage(t.coverPublicId);
  await activity.log(req, 'TOUR_COVER_UPDATED', 'TourPackage', id);
  return getTour(id);
}

// ─────────────────────────── Images (gallery) ───────────────────────────
// type: 'destination' | 'tour'. Both tables feed the public Gallery page.

const IMAGE_MODELS = {
  destination: { model: () => prisma.destinationImage, parent: () => prisma.destination, fk: 'destinationId', folder: 'destinations' },
  tour: { model: () => prisma.tourImage, parent: () => prisma.tourPackage, fk: 'tourPackageId', folder: 'tours' },
};

async function addImages(type, parentId, files, meta, req) {
  const cfg = IMAGE_MODELS[type];
  if (!(await cfg.parent().findUnique({ where: { id: parentId } }))) throw ApiError.notFound('Not found');
  if (!files?.length) throw ApiError.badRequest('Please choose at least one image');
  const max = await cfg.model().aggregate({ where: { [cfg.fk]: parentId }, _max: { sortOrder: true } });
  let order = (max._max.sortOrder ?? -1) + 1;
  const created = [];
  for (const file of files) {
    const img = await upload.uploadImage(file, cfg.folder);
    created.push(
      await cfg.model().create({
        data: { [cfg.fk]: parentId, url: img.url, publicId: img.publicId, altText: meta.altText || null, caption: meta.caption || null, showInGallery: meta.showInGallery ?? true, sortOrder: order++ },
      })
    );
  }
  await activity.log(req, 'IMAGES_ADDED', type === 'tour' ? 'TourPackage' : 'Destination', parentId, { count: created.length });
  return created.map(s.image);
}

async function updateImage(type, imageId, data, req) {
  const cfg = IMAGE_MODELS[type];
  const img = await cfg.model().findUnique({ where: { id: imageId } });
  if (!img) throw ApiError.notFound('Image not found');
  const updated = await cfg.model().update({ where: { id: imageId }, data: pick(data, ['altText', 'caption', 'showInGallery', 'sortOrder']) });
  await activity.log(req, 'IMAGE_UPDATED', `${type}Image`, imageId, pick(data, ['caption', 'showInGallery', 'sortOrder']));
  return s.image(updated);
}

async function deleteImage(type, imageId, req) {
  const cfg = IMAGE_MODELS[type];
  const img = await cfg.model().findUnique({ where: { id: imageId } });
  if (!img) throw ApiError.notFound('Image not found');
  await cfg.model().delete({ where: { id: imageId } });
  await upload.deleteImage(img.publicId);
  await activity.log(req, 'IMAGE_DELETED', `${type}Image`, imageId, { [cfg.fk]: img[cfg.fk] });
}

/** Every image (both tables) for the admin Gallery page. */
async function listGallery(q) {
  const where = { ...(q.showInGallery !== undefined && { showInGallery: q.showInGallery }) };
  const [dest, tours] = await Promise.all([
    q.tourPackageId ? [] : prisma.destinationImage.findMany({ where: { ...where, ...(q.destinationId && { destinationId: q.destinationId }) }, include: { destination: { select: { id: true, name: true } } }, orderBy: [{ destinationId: 'asc' }, { sortOrder: 'asc' }] }),
    q.destinationId && !q.tourPackageId
      ? prisma.tourImage.findMany({ where: { ...where, tourPackage: { destinationId: q.destinationId } }, include: { tourPackage: { select: { id: true, title: true } } }, orderBy: [{ tourPackageId: 'asc' }, { sortOrder: 'asc' }] })
      : prisma.tourImage.findMany({ where: { ...where, ...(q.tourPackageId && { tourPackageId: q.tourPackageId }) }, include: { tourPackage: { select: { id: true, title: true } } }, orderBy: [{ tourPackageId: 'asc' }, { sortOrder: 'asc' }] }),
  ]);
  return [
    ...dest.map((i) => ({ ...s.image(i), type: 'destination', parent: { id: i.destination.id, name: i.destination.name } })),
    ...tours.map((i) => ({ ...s.image(i), type: 'tour', parent: { id: i.tourPackage.id, name: i.tourPackage.title } })),
  ];
}

module.exports = {
  listDestinations, getDestination, createDestination, updateDestination, deleteDestination, setDestinationCover,
  listCategories, createCategory, updateCategory, deleteCategory,
  listTours, getTour, createTour, updateTour, deleteTour, setTourCover,
  addImages, updateImage, deleteImage, listGallery,
};
