/**
 * Daily tours. A tour with "dailyDepartures" on is offered every day, so staff do not add each date by hand:
 * the system keeps an OPEN departure for every day from tomorrow up to the tour's book-ahead window
 * (two years, moving forward every day, so guests can pick any date; rows marked auto = true). Staff only switch single dates off (CLOSED) or back on.
 *
 * A date that already has any departure for the tour (open, closed, cancelled or completed) is never
 * filled again, so a date switched off stays off.
 */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { today, addDays, ymdOf, dateOnly } = require('../utils/dates');
const activity = require('./activityLogService');

const DAILY_SELECT = { id: true, title: true, status: true, durationDays: true, dailyDepartures: true, dailyDepartureTime: true, dailyDepartureTimes: true, bookAheadDays: true, dailyCapacity: true };

/** The times a daily tour leaves: several for a van that runs more than once a day, otherwise its one pick-up time. */
const timesOf = (t) => (Array.isArray(t.dailyDepartureTimes) && t.dailyDepartureTimes.length ? t.dailyDepartureTimes : [t.dailyDepartureTime || null]);

const autoRow = (t, date, status = 'OPEN', time = timesOf(t)[0]) => ({
  tourPackageId: t.id,
  departureDate: date,
  returnDate: addDays(date, Math.max(0, t.durationDays - 1)),
  departureTime: time,
  maxCapacity: t.dailyCapacity,
  status,
  auto: true,
});
/** One departure per daily time on that date. */
const autoRows = (t, date, status = 'OPEN') => timesOf(t).map((time) => autoRow(t, date, status, time));

/**
 * Runs `fn(tx)` while holding a MySQL named lock, so fills from start-up, the timer and admin saves
 * never create the same date twice. GET_LOCK belongs to a connection, hence the interactive transaction.
 */
async function withLock(fn) {
  return prisma.$transaction(
    async (tx) => {
      const [{ got }] = await tx.$queryRaw`SELECT GET_LOCK('daily_departures', 20) AS got`;
      if (!Number(got)) throw new Error('Could not get the daily-departures lock');
      try {
        return await fn(tx);
      } finally {
        await tx.$queryRaw`SELECT RELEASE_LOCK('daily_departures') AS released`;
      }
    },
    { timeout: 120_000, maxWait: 30_000 },
  );
}

/** Creates the missing daily departures. Returns how many were created. */
async function fill(tourPackageIds = null) {
  const tours = await prisma.tourPackage.findMany({
    where: { dailyDepartures: true, status: 'ACTIVE', ...(tourPackageIds && { id: { in: tourPackageIds } }) },
    select: DAILY_SELECT,
  });
  if (!tours.length) return 0;
  return withLock(async (tx) => {
    const start = addDays(today(), 1);
    let created = 0;
    for (const t of tours) {
      const end = addDays(today(), t.bookAheadDays);
      const existing = await tx.tourSchedule.findMany({ where: { tourPackageId: t.id, departureDate: { gte: start, lte: end } }, select: { departureDate: true, departureTime: true, status: true } });
      const times = timesOf(t);
      const rows = [];
      if (times.length === 1) {
        // One departure a day: a date that has any departure is left alone.
        const taken = new Set(existing.map((e) => ymdOf(e.departureDate)));
        for (let d = start; d <= end; d = addDays(d, 1)) if (!taken.has(ymdOf(d))) rows.push(autoRow(t, d));
      } else {
        // Several a day: each missing time is added, except on a date that was switched off.
        const taken = new Set(existing.map((e) => `${ymdOf(e.departureDate)}|${e.departureTime ?? ''}`));
        const off = new Set(existing.filter((e) => e.status === 'CLOSED').map((e) => ymdOf(e.departureDate)));
        for (let d = start; d <= end; d = addDays(d, 1)) {
          if (off.has(ymdOf(d))) continue;
          for (const time of times) if (!taken.has(`${ymdOf(d)}|${time ?? ''}`)) rows.push(autoRow(t, d, 'OPEN', time));
        }
      }
      if (rows.length) await tx.tourSchedule.createMany({ data: rows });
      created += rows.length;
    }
    return created;
  });
}

/**
 * After a tour's daily settings change: future automatic departures that nobody booked follow the new
 * pick-up time and seats; if the tour no longer runs daily (or is no longer active), they are removed.
 * Departures with reservations are never touched.
 */
async function afterTourSaved(tourId) {
  const t = await prisma.tourPackage.findUnique({ where: { id: tourId }, select: DAILY_SELECT });
  if (!t) return;
  const unbooked = { tourPackageId: t.id, auto: true, departureDate: { gt: today() }, bookings: { none: {} } };
  if (!t.dailyDepartures || t.status !== 'ACTIVE') {
    await prisma.tourSchedule.deleteMany({ where: { ...unbooked, status: 'OPEN' } });
    return;
  }
  const times = timesOf(t);
  if (times.length === 1) {
    // Back to one departure a day (e.g. a van that left several times): keep one unbooked departure per
    // date, the one at the time if there is one, then move them all to the time.
    const rows = await prisma.tourSchedule.findMany({ where: { ...unbooked, status: 'OPEN' }, select: { id: true, departureDate: true, departureTime: true }, orderBy: { departureTime: 'asc' } });
    const byDate = new Map();
    for (const r of rows) byDate.set(ymdOf(r.departureDate), [...(byDate.get(ymdOf(r.departureDate)) ?? []), r]);
    const extra = [];
    for (const list of byDate.values()) {
      if (list.length < 2) continue;
      const keep = list.find((r) => r.departureTime === times[0]) ?? list[0];
      extra.push(...list.filter((r) => r !== keep).map((r) => r.id));
    }
    if (extra.length) await prisma.tourSchedule.deleteMany({ where: { id: { in: extra } } });
    await prisma.tourSchedule.updateMany({ where: unbooked, data: { departureTime: times[0], maxCapacity: t.dailyCapacity } });
  } else {
    // Times taken off the list: their open, unbooked departures go; the new times are added by the fill.
    await prisma.tourSchedule.deleteMany({ where: { ...unbooked, status: 'OPEN', OR: [{ departureTime: null }, { departureTime: { notIn: times } }] } });
    await prisma.tourSchedule.updateMany({ where: unbooked, data: { maxCapacity: t.dailyCapacity } });
  }
  await fill([t.id]);
}

/** Runs shortly after start-up, then every 6 hours (each day the window moves on by one day). */
function start({ everyMs = 6 * 60 * 60 * 1000, firstAfterMs = 15 * 1000 } = {}) {
  const run = () =>
    fill()
      .then((n) => n && console.log(`[daily-departures] added ${n} departure(s)`))
      .catch((err) => console.error('[daily-departures] failed:', err.message));
  const first = setTimeout(run, firstAfterMs);
  const timer = setInterval(run, everyMs);
  first.unref?.();
  timer.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}

/**
 * Switch dates on or off for one tour, or (tourPackageId null) for every active tour.
 * Off: open departures on those dates are closed (existing reservations stay; no new ones can be made).
 *      A date with no departure gets a closed placeholder, so the daily fill leaves it alone.
 * On:  closed departures reopen; a date with no open/closed departure gets a new open one.
 */
async function setAvailability({ tourPackageId = null, dates, available }, req) {
  const days = [...new Set(dates)].map((ymd) => ({ ymd, date: dateOnly(ymd) }));
  const bad = days.find((d) => !d.date);
  if (bad) throw ApiError.unprocessable('Invalid date', [{ field: 'dates', message: `${bad.ymd} is not a valid date` }]);
  if (days.some((d) => d.date <= today())) throw ApiError.unprocessable('Only future dates can be changed', [{ field: 'dates', message: 'Choose dates after today' }]);

  const tours = await prisma.tourPackage.findMany({
    where: tourPackageId ? { id: tourPackageId } : { status: 'ACTIVE' },
    select: DAILY_SELECT,
  });
  if (tourPackageId && !tours.length) throw ApiError.notFound('Tour package not found');
  if (tours.some((t) => t.status === 'ARCHIVED')) throw ApiError.unprocessable('This tour is archived');

  const result = await withLock(async (tx) => {
    let changed = 0;
    let withReservations = 0;
    const dateList = days.map((d) => d.date);
    const rows = await tx.tourSchedule.findMany({
      where: { tourPackageId: { in: tours.map((t) => t.id) }, departureDate: { in: dateList } },
      select: { id: true, tourPackageId: true, departureDate: true, status: true, reservedSlots: true },
    });
    const key = (tourId, date) => `${tourId}|${ymdOf(date)}`;
    const byKey = new Map();
    for (const r of rows) byKey.set(key(r.tourPackageId, r.departureDate), [...(byKey.get(key(r.tourPackageId, r.departureDate)) ?? []), r]);
    const create = [];
    for (const t of tours) {
      for (const d of days) {
        const here = byKey.get(key(t.id, d.date)) ?? [];
        const live = here.filter((r) => r.status === 'OPEN' || r.status === 'CLOSED');
        if (available) {
          const closed = live.filter((r) => r.status === 'CLOSED').map((r) => r.id);
          if (closed.length) {
            await tx.tourSchedule.updateMany({ where: { id: { in: closed } }, data: { status: 'OPEN' } });
            changed += closed.length;
          } else if (!live.length) {
            create.push(...autoRows(t, d.date, 'OPEN'));
          }
        } else {
          const open = live.filter((r) => r.status === 'OPEN');
          if (open.length) {
            await tx.tourSchedule.updateMany({ where: { id: { in: open.map((r) => r.id) } }, data: { status: 'CLOSED' } });
            changed += open.length;
            withReservations += open.filter((r) => r.reservedSlots > 0).length;
          } else if (!live.length) {
            create.push(...autoRows(t, d.date, 'CLOSED'));
          }
        }
      }
    }
    if (create.length) await tx.tourSchedule.createMany({ data: create });
    return { changed: changed + create.length, withReservations };
  });
  await activity.log(req, available ? 'DATES_OPENED' : 'DATES_CLOSED', 'TourPackage', tourPackageId, {
    tours: tourPackageId ? 1 : tours.length,
    dates: days.map((d) => d.ymd),
    changed: result.changed,
  });
  return result;
}

/** Departures in one month for the admin calendar (one tour, or all tours when tourPackageId is null). */
async function month({ tourPackageId = null, month: ym }) {
  const first = dateOnly(`${ym}-01`);
  if (!first) throw ApiError.unprocessable('Invalid month', [{ field: 'month', message: 'Use YYYY-MM' }]);
  const last = addDays(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1)), -1);
  const rows = await prisma.tourSchedule.findMany({
    where: { departureDate: { gte: first, lte: last }, ...(tourPackageId ? { tourPackageId } : { tourPackage: { status: { not: 'ARCHIVED' } } }) },
    select: {
      id: true,
      tourPackageId: true,
      departureDate: true,
      departureTime: true,
      status: true,
      reservedSlots: true,
      auto: true,
      _count: { select: { bookings: { where: { status: { in: ['PENDING', 'CONFIRMED'] } } } } },
    },
    orderBy: [{ departureDate: 'asc' }, { departureTime: 'asc' }],
  });
  return rows.map((r) => ({
    id: r.id,
    tourPackageId: r.tourPackageId,
    date: ymdOf(r.departureDate),
    departureTime: r.departureTime,
    status: r.status,
    travelers: r.reservedSlots,
    reservations: r._count.bookings,
    auto: r.auto,
  }));
}

module.exports = { fill, afterTourSaved, start, setAvailability, month };
