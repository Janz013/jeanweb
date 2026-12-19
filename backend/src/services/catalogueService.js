/**
 * Public, read-only catalogue: only ACTIVE destinations/categories/packages are visible.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { paginate, pageMeta } = require('../utils/pagination');
const { today, ymdOf, dateOnly } = require('../utils/dates');

/** Packages a visitor may see. */
const visiblePackage = () => ({ status: 'ACTIVE', destination: { status: 'ACTIVE' }, category: { status: 'ACTIVE' } });

/**
 * Schedules that can still be booked: OPEN and in the future. There is no seat limit for customers:
 * when a departure has more travelers than the agency can take, staff pass them to a partner agency.
 */
const bookableSchedule = (extra = {}) => ({
  status: 'OPEN',
  departureDate: { gt: today() },
  ...extra,
});

const cardInclude = {
  destination: { select: { id: true, name: true, slug: true } },
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { sortOrder: 'asc' }, take: 1 },
};

/** Adds nextDeparture + rating to package cards (2 grouped queries, no N+1). */
async function decorateCards(packages) {
  const ids = packages.map((p) => p.id);
  if (!ids.length) return [];
  const [next, ratings] = await Promise.all([
    prisma.tourSchedule.groupBy({ by: ['tourPackageId'], where: bookableSchedule({ tourPackageId: { in: ids } }), _min: { departureDate: true } }),
    prisma.review.groupBy({ by: ['tourPackageId'], where: { tourPackageId: { in: ids }, status: 'APPROVED' }, _avg: { rating: true }, _count: { _all: true } }),
  ]);
  const nextBy = new Map(next.map((n) => [n.tourPackageId, ymdOf(n._min.departureDate)]));
  const rateBy = new Map(ratings.map((r) => [r.tourPackageId, { average: Number(r._avg.rating?.toFixed(1) ?? 0), count: r._count._all }]));
  return packages.map((p) =>
    s.tourCard({ ...p, nextDeparture: nextBy.get(p.id) ?? null, rating: rateBy.get(p.id) ?? { average: 0, count: 0 } })
  );
}

const TOUR_SORTS = {
  newest: [{ createdAt: 'desc' }],
  price_asc: [{ price: 'asc' }],
  price_desc: [{ price: 'desc' }],
  duration_asc: [{ durationDays: 'asc' }, { price: 'asc' }],
  duration_desc: [{ durationDays: 'desc' }, { price: 'asc' }],
  featured: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
  popular: [{ bookings: { _count: 'desc' } }, { isFeatured: 'desc' }],
};

async function listTours(q) {
  const pg = paginate(q, 12);
  const and = [visiblePackage()];
  if (q.q) and.push({ OR: [{ title: { contains: q.q } }, { shortDescription: { contains: q.q } }, { destination: { name: { contains: q.q } } }] });
  if (q.destination) and.push({ destination: { slug: q.destination } });
  if (q.category) and.push({ category: { slug: q.category } });
  if (q.minPrice !== undefined || q.maxPrice !== undefined) and.push({ price: { ...(q.minPrice !== undefined && { gte: q.minPrice }), ...(q.maxPrice !== undefined && { lte: q.maxPrice }) } });
  if (q.minDays !== undefined || q.maxDays !== undefined) and.push({ durationDays: { ...(q.minDays !== undefined && { gte: q.minDays }), ...(q.maxDays !== undefined && { lte: q.maxDays }) } });
  if (q.featured) and.push({ isFeatured: true });
  if (q.date) {
    and.push({ schedules: { some: bookableSchedule({ departureDate: dateOnly(q.date) }) } });
  } else if (q.available) {
    and.push({ schedules: { some: bookableSchedule() } });
  }
  const where = { AND: and };
  const [rows, total] = await Promise.all([
    prisma.tourPackage.findMany({ where, include: cardInclude, orderBy: TOUR_SORTS[q.sort] ?? TOUR_SORTS.featured, skip: pg.skip, take: pg.take }),
    prisma.tourPackage.count({ where }),
  ]);
  return { items: await decorateCards(rows), meta: pageMeta(pg, total) };
}

async function getTour(slug) {
  const t = await prisma.tourPackage.findFirst({
    where: { slug, ...visiblePackage() },
    include: {
      destination: { select: { id: true, name: true, slug: true } },
      category: { select: { id: true, name: true, slug: true } },
      images: { orderBy: { sortOrder: 'asc' } },
      inclusions: { orderBy: { sortOrder: 'asc' } },
      exclusions: { orderBy: { sortOrder: 'asc' } },
      itineraries: { orderBy: { dayNumber: 'asc' } },
    },
  });
  if (!t) throw ApiError.notFound('Tour not found');
  const [schedules, reviews, agg] = await Promise.all([
    upcomingSchedules(t.id, { limit: 370 }), // daily tours: up to a year of dates (shown as a calendar)
    prisma.review.findMany({ where: { tourPackageId: t.id, status: 'APPROVED' }, orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.review.aggregate({ where: { tourPackageId: t.id, status: 'APPROVED' }, _avg: { rating: true }, _count: { _all: true } }),
  ]);
  return {
    ...s.tourDetail(t),
    rating: { average: Number(agg._avg.rating?.toFixed(1) ?? 0), count: agg._count._all },
    schedules,
    reviews: reviews.map((r) => s.review(r)),
  };
}

/** Future OPEN schedules for the public calendar (no seat counts: customers are never limited by capacity). */
async function upcomingSchedules(tourPackageId, { from, to, limit = 120 } = {}) {
  const rows = await prisma.tourSchedule.findMany({
    where: {
      tourPackageId,
      status: 'OPEN',
      departureDate: { gt: today(), ...(from && { gte: dateOnly(from) }), ...(to && { lte: dateOnly(to) }) },
    },
    orderBy: [{ departureDate: 'asc' }, { departureTime: 'asc' }],
    take: limit,
  });
  const pkg = await prisma.tourPackage.findUnique({ where: { id: tourPackageId }, select: { price: true } });
  return rows.map((r) => ({ ...s.publicSchedule(r), price: (r.priceOverride ?? pkg.price).toFixed(2) }));
}

async function tourSchedules(slug, q) {
  const t = await prisma.tourPackage.findFirst({ where: { slug, ...visiblePackage() }, select: { id: true } });
  if (!t) throw ApiError.notFound('Tour not found');
  return upcomingSchedules(t.id, q);
}

async function listDestinations(q) {
  const pg = paginate(q, 12);
  const where = {
    status: 'ACTIVE',
    ...(q.q && { OR: [{ name: { contains: q.q } }, { city: { contains: q.q } }, { region: { contains: q.q } }, { shortDescription: { contains: q.q } }] }),
    ...(q.featured && { isFeatured: true }),
    ...(q.region && { region: q.region }),
  };
  const [rows, total] = await Promise.all([
    prisma.destination.findMany({
      where,
      include: {
        _count: { select: { packages: { where: { status: 'ACTIVE', category: { status: 'ACTIVE' } } } } },
        // A few extra photos, so the destination cards can slowly cycle through them after the cover.
        images: { orderBy: { sortOrder: 'asc' }, take: 5 },
        // ...and photos from its own tours, which are of the same place.
        packages: { where: visiblePackage(), orderBy: TOUR_SORTS.featured, take: 3, select: { coverImageUrl: true, images: { orderBy: { sortOrder: 'asc' }, take: 2, select: { url: true } } } },
      },
      orderBy: [{ isFeatured: 'desc' }, { name: 'asc' }],
      skip: pg.skip,
      take: pg.take,
    }),
    prisma.destination.count({ where }),
  ]);
  const tourPhotos = (d) => d.packages.flatMap((p) => [p.coverImageUrl, ...p.images.map((im) => im.url)]).filter(Boolean).slice(0, 6);
  return { items: rows.map((d) => ({ ...s.destination(d), tourPhotos: tourPhotos(d) })), meta: pageMeta(pg, total) };
}

async function getDestination(slug) {
  const d = await prisma.destination.findFirst({ where: { slug, status: 'ACTIVE' }, include: { images: { orderBy: { sortOrder: 'asc' } } } });
  if (!d) throw ApiError.notFound('Destination not found');
  const packages = await prisma.tourPackage.findMany({ where: { destinationId: d.id, ...visiblePackage() }, include: cardInclude, orderBy: TOUR_SORTS.featured });
  return { ...s.destination(d), packages: await decorateCards(packages) };
}

async function listCategories() {
  const rows = await prisma.tourCategory.findMany({
    where: { status: 'ACTIVE' },
    include: { _count: { select: { packages: { where: { status: 'ACTIVE', destination: { status: 'ACTIVE' } } } } } },
    orderBy: { name: 'asc' },
  });
  return rows.map(s.category);
}

/** Public gallery: destination + tour images flagged show_in_gallery, with filter groups. */
async function gallery({ destination, tour } = {}) {
  const [dest, tours] = await Promise.all([
    tour
      ? []
      : prisma.destinationImage.findMany({
          where: { showInGallery: true, destination: { status: 'ACTIVE', ...(destination && { slug: destination }) } },
          include: { destination: { select: { name: true, slug: true } } },
          orderBy: [{ destinationId: 'asc' }, { sortOrder: 'asc' }],
          take: 300,
        }),
    prisma.tourImage.findMany({
      where: { showInGallery: true, tourPackage: { ...visiblePackage(), ...(tour && { slug: tour }), ...(destination && { destination: { slug: destination, status: 'ACTIVE' } }) } },
      include: { tourPackage: { select: { title: true, slug: true, destination: { select: { name: true, slug: true } } } } },
      orderBy: [{ tourPackageId: 'asc' }, { sortOrder: 'asc' }],
      take: 300,
    }),
  ]);
  const items = [
    ...dest.map((i) => ({ ...s.image(i), source: 'destination', destination: i.destination, tourPackage: null })),
    ...tours.map((i) => ({ ...s.image(i), source: 'tour', destination: i.tourPackage.destination, tourPackage: { title: i.tourPackage.title, slug: i.tourPackage.slug } })),
  ];
  const groups = {
    destinations: [...new Map(items.map((i) => [i.destination.slug, i.destination])).values()],
    tours: [...new Map(items.filter((i) => i.tourPackage).map((i) => [i.tourPackage.slug, i.tourPackage])).values()],
  };
  return { items, groups };
}

const PUBLIC_SETTING_KEYS = ['company', 'social', 'branding', 'about', 'homepage', 'cancellation_policy', 'payment_instructions', 'booking', 'legal'];

async function publicSettings() {
  const rows = await prisma.websiteSetting.findMany({ where: { key: { in: PUBLIC_SETTING_KEYS } } });
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

async function featuredReviews(limit = 9) {
  const rows = await prisma.review.findMany({
    where: { status: 'APPROVED', isFeatured: true },
    include: { tourPackage: { select: { id: true, title: true, slug: true } } },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map((r) => s.review(r));
}

/** Small aggregate used by the homepage (one round-trip). */
async function homepage() {
  const [settings, featuredDestinations, featuredTours, popularTours, testimonials] = await Promise.all([
    publicSettings(),
    listDestinations({ featured: true, limit: 6 }),
    listTours({ featured: true, sort: 'featured', limit: 6 }),
    listTours({ sort: 'popular', limit: 6 }),
    featuredReviews(6),
  ]);
  return {
    settings,
    featuredDestinations: featuredDestinations.items,
    featuredTours: featuredTours.items,
    popularTours: popularTours.items,
    testimonials,
  };
}

module.exports = {
  listTours,
  getTour,
  tourSchedules,
  listDestinations,
  getDestination,
  listCategories,
  gallery,
  publicSettings,
  featuredReviews,
  homepage,
  bookableSchedule,
  PUBLIC_SETTING_KEYS,
};
