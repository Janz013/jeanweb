/**
 * Departure schedules. There is no seat limit: reserved_slots is just how many travelers are booked.
 * (max_capacity is a leftover column, filled with a default.)
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { today, dateOnly, addDays, ymdOf } = require('../utils/dates');
const { paginate, pageMeta } = require('../utils/pagination');
const activity = require('./activityLogService');
const bookingService = require('./bookingService');

/** Seats are not tracked any more; the column still needs a number. */
const DEFAULT_CAPACITY = 20;
const include = { tourPackage: { select: { id: true, title: true, slug: true } }, _count: { select: { bookings: true } } };

async function list(q) {
  const pg = paginate(q, 31);
  const where = {
    ...(q.tourPackageId && { tourPackageId: q.tourPackageId }),
    ...(q.status && { status: q.status }),
    // Most days are open but empty (daily tours have a departure every day): unless asked for all,
    // list only the departures that have reservations. The calendar shows which days are open.
    ...(!q.all && { bookings: { some: {} } }),
    ...((q.from || q.to || q.upcoming) && {
      departureDate: {
        ...(q.upcoming && { gte: today() }),
        ...(q.from && { gte: dateOnly(q.from) }),
        ...(q.to && { lte: dateOnly(q.to) }),
      },
    }),
  };
  const [rows, total] = await Promise.all([
    prisma.tourSchedule.findMany({ where, include, orderBy: [{ departureDate: 'asc' }, { departureTime: 'asc' }], skip: pg.skip, take: pg.take }),
    prisma.tourSchedule.count({ where }),
  ]);
  return { items: rows.map((r) => s.schedule(r, { includeInternal: true })), meta: pageMeta(pg, total) };
}

async function get(id) {
  const r = await prisma.tourSchedule.findUnique({ where: { id }, include });
  if (!r) throw ApiError.notFound('Schedule not found');
  const bookings = await prisma.booking.findMany({
    where: { scheduleId: id },
    select: { id: true, referenceNo: true, contactName: true, numTravelers: true, status: true, paymentStatus: true },
    orderBy: { createdAt: 'asc' },
  });
  return { ...s.schedule(r, { includeInternal: true }), bookings };
}

async function assertBookablePackage(tourPackageId) {
  const pkg = await prisma.tourPackage.findUnique({ where: { id: tourPackageId } });
  if (!pkg) throw ApiError.unprocessable('Tour package not found', [{ field: 'tourPackageId', message: 'Choose an existing tour' }]);
  if (pkg.status === 'ARCHIVED') throw ApiError.unprocessable('This tour is archived');
  return pkg;
}

function assertFuture(ymd, field = 'departureDate') {
  const d = dateOnly(ymd);
  if (!d) throw ApiError.unprocessable('Invalid date', [{ field, message: 'Invalid date' }]);
  if (d <= today()) throw ApiError.unprocessable('Departure date must be in the future', [{ field, message: 'Must be after today' }]);
  return d;
}

async function create(data, req) {
  const pkg = await assertBookablePackage(data.tourPackageId);
  const departureDate = assertFuture(data.departureDate);
  const returnDate = data.returnDate ? dateOnly(data.returnDate) : addDays(departureDate, Math.max(0, pkg.durationDays - 1));
  if (returnDate < departureDate) throw ApiError.unprocessable('Return date cannot be before departure', [{ field: 'returnDate', message: 'Must be on or after the departure date' }]);
  const r = await prisma.tourSchedule.create({
    data: {
      tourPackageId: pkg.id,
      departureDate,
      returnDate,
      departureTime: data.departureTime || null,
      maxCapacity: data.maxCapacity ?? DEFAULT_CAPACITY,
      priceOverride: data.priceOverride ?? null,
      notes: data.notes || null,
    },
  });
  await activity.log(req, 'SCHEDULE_CREATED', 'TourSchedule', r.id, { tourPackageId: pkg.id, departureDate: data.departureDate });
  return get(r.id);
}

/** Create many departures at once (e.g. a daily tour): skips dates that already have this time. */
async function createBulk(data, req) {
  const pkg = await assertBookablePackage(data.tourPackageId);
  const start = assertFuture(data.startDate, 'startDate');
  const end = dateOnly(data.endDate);
  if (!end || end < start) throw ApiError.unprocessable('End date must be on or after the start date', [{ field: 'endDate', message: 'Invalid range' }]);
  const days = Math.round((end - start) / 864e5) + 1;
  if (days > 366) throw ApiError.unprocessable('Range is too long (max 1 year)');
  const weekdays = data.weekdays?.length ? new Set(data.weekdays) : null; // 0=Sun … 6=Sat

  const existing = await prisma.tourSchedule.findMany({
    where: { tourPackageId: pkg.id, departureDate: { gte: start, lte: end }, departureTime: data.departureTime || null },
    select: { departureDate: true },
  });
  const taken = new Set(existing.map((e) => ymdOf(e.departureDate)));
  const rows = [];
  let skipped = 0; // dates that already had a departure at this time (unticked weekdays don't count)
  for (let i = 0; i < days; i++) {
    const d = addDays(start, i);
    if (weekdays && !weekdays.has(d.getUTCDay())) continue;
    if (taken.has(ymdOf(d))) {
      skipped++;
      continue;
    }
    rows.push({
      tourPackageId: pkg.id,
      departureDate: d,
      returnDate: addDays(d, Math.max(0, pkg.durationDays - 1)),
      departureTime: data.departureTime || null,
      maxCapacity: data.maxCapacity ?? DEFAULT_CAPACITY,
      priceOverride: data.priceOverride ?? null,
      notes: data.notes || null,
    });
  }
  if (rows.length) await prisma.tourSchedule.createMany({ data: rows });
  await activity.log(req, 'SCHEDULES_BULK_CREATED', 'TourPackage', pkg.id, { from: data.startDate, to: data.endDate, created: rows.length, skipped });
  return { created: rows.length, skipped };
}

async function update(id, data, req) {
  const current = await prisma.tourSchedule.findUnique({ where: { id }, include: { _count: { select: { bookings: { where: { status: { in: ['PENDING', 'CONFIRMED'] } } } } } } });
  if (!current) throw ApiError.notFound('Schedule not found');
  if (['CANCELLED', 'COMPLETED'].includes(current.status)) throw ApiError.conflict(`A ${current.status.toLowerCase()} schedule cannot be edited`);

  const patch = {};
  if (data.departureDate && data.departureDate !== ymdOf(current.departureDate)) {
    // Bookings keep a snapshot of the travel date: moving a schedule with active bookings would desync them.
    if (current._count.bookings > 0) throw ApiError.conflict('This schedule has active reservations, so its date cannot be changed. Cancel the schedule or move each reservation instead.');
    patch.departureDate = assertFuture(data.departureDate);
  }
  if (data.returnDate !== undefined) patch.returnDate = data.returnDate ? dateOnly(data.returnDate) : null;
  for (const k of ['departureTime', 'notes']) if (data[k] !== undefined) patch[k] = data[k] || null;
  if (data.priceOverride !== undefined) patch.priceOverride = data.priceOverride; // affects NEW bookings only
  if (data.status) {
    if (!['OPEN', 'CLOSED'].includes(data.status)) throw ApiError.unprocessable('Use the cancel or complete actions for those statuses');
    patch.status = data.status;
  }

  await prisma.$transaction(async (tx) => {
    // max_capacity is a leftover column (no seat limit); kept writable for older API clients.
    if (data.maxCapacity !== undefined && data.maxCapacity !== current.maxCapacity) patch.maxCapacity = data.maxCapacity;
    if (Object.keys(patch).length) await tx.tourSchedule.update({ where: { id }, data: patch });
  });
  await activity.log(req, 'SCHEDULE_UPDATED', 'TourSchedule', id, { ...data });
  return get(id);
}

/** Cancel a departure: every active reservation on it is cancelled (seats released) and notified. */
async function cancel(id, reason, req) {
  const current = await prisma.tourSchedule.findUnique({ where: { id } });
  if (!current) throw ApiError.notFound('Schedule not found');
  if (current.status === 'CANCELLED') throw ApiError.conflict('This schedule is already cancelled');
  if (current.status === 'COMPLETED') throw ApiError.conflict('A completed schedule cannot be cancelled');

  // Close first so no new bookings land while we cancel the existing ones.
  await prisma.tourSchedule.update({ where: { id }, data: { status: 'CLOSED' } });
  const active = await prisma.booking.findMany({ where: { scheduleId: id, status: { in: ['PENDING', 'CONFIRMED'] } }, select: { id: true } });
  const remarks = `Departure cancelled by the agency${reason ? `: ${reason}` : ''}`;
  const cancelled = [];
  for (const b of active) {
    const booking = await bookingService.transition(b.id, 'CANCELLED', { actorId: req.user.id, remarks });
    bookingService.afterStatusChange(booking, { remarks });
    cancelled.push(booking.referenceNo);
  }
  await prisma.tourSchedule.update({ where: { id }, data: { status: 'CANCELLED', notes: reason ? `Cancelled: ${reason}` : current.notes } });
  await activity.log(req, 'SCHEDULE_CANCELLED', 'TourSchedule', id, { reason, cancelledBookings: cancelled });
  return { schedule: await get(id), cancelledBookings: cancelled };
}

async function complete(id, req) {
  const current = await prisma.tourSchedule.findUnique({ where: { id } });
  if (!current) throw ApiError.notFound('Schedule not found');
  if (current.departureDate > today()) throw ApiError.conflict('A schedule can only be completed on or after its departure date');
  await prisma.tourSchedule.update({ where: { id }, data: { status: 'COMPLETED' } });
  await activity.log(req, 'SCHEDULE_COMPLETED', 'TourSchedule', id);
  return get(id);
}

/** Only schedules that never had a booking can be deleted. */
async function remove(id, req) {
  const r = await prisma.tourSchedule.findUnique({ where: { id }, include: { _count: { select: { bookings: true } } } });
  if (!r) throw ApiError.notFound('Schedule not found');
  if (r._count.bookings > 0) throw ApiError.conflict('This schedule has reservations. Cancel or close it instead of deleting.');
  await prisma.tourSchedule.delete({ where: { id } });
  await activity.log(req, 'SCHEDULE_DELETED', 'TourSchedule', id, { departureDate: ymdOf(r.departureDate) });
}

module.exports = { list, get, create, createBulk, update, cancel, complete, remove };
