const { request, app, prisma, ADMIN, loginAs, seededPackage, bookingBody, unique, today, addDays, ymdOf } = require('./helpers');
const daily = require('../src/services/dailyDepartureService');

afterAll(() => prisma.$disconnect());

const ymdIn = (n) => ymdOf(addDays(today(), n));

/** A daily tour of our own, so the shared seeded tour is not filled with 90 departures. */
async function dailyTour(extra = {}) {
  const base = await seededPackage();
  return prisma.tourPackage.create({
    data: {
      destinationId: base.destinationId,
      categoryId: base.categoryId,
      title: unique('Daily '),
      slug: unique('daily-'),
      price: '1500.00',
      durationDays: 1,
      status: 'ACTIVE',
      dailyDepartures: true,
      dailyDepartureTime: '08:30',
      bookAheadDays: 20,
      dailyCapacity: 12,
      ...extra,
    },
  });
}
const rowsOf = (tourPackageId) => prisma.tourSchedule.findMany({ where: { tourPackageId }, orderBy: { departureDate: 'asc' } });

describe('Daily departures', () => {
  test('fills one open departure per day from tomorrow to the book-ahead window, only once', async () => {
    const t = await dailyTour();
    expect(await daily.fill([t.id])).toBe(20);
    const rows = await rowsOf(t.id);
    expect(rows.map((r) => ymdOf(r.departureDate))).toEqual(Array.from({ length: 20 }, (_, i) => ymdIn(i + 1)));
    expect(rows[0]).toMatchObject({ status: 'OPEN', auto: true, departureTime: '08:30', maxCapacity: 12 });
    expect(await daily.fill([t.id])).toBe(0);
  });

  test('a new daily tour can be booked on any day of the next two years', async () => {
    const t = await dailyTour({ bookAheadDays: undefined }); // the default window
    expect(t.bookAheadDays).toBe(730);
    expect(await daily.fill([t.id])).toBe(730);
    const res = await request(app).get(`/api/tours/${t.slug}`);
    expect(res.status).toBe(200);
    expect(res.body.data.schedules).toHaveLength(730);
    expect(res.body.data.schedules.at(-1).departureDate).toBe(ymdIn(730));
  });

  test('inactive tours and tours that are not daily are not filled', async () => {
    const off = await dailyTour({ dailyDepartures: false });
    const hidden = await dailyTour({ status: 'INACTIVE' });
    await daily.fill([off.id, hidden.id]);
    expect(await rowsOf(off.id)).toHaveLength(0);
    expect(await rowsOf(hidden.id)).toHaveLength(0);
  });

  test('a date switched off stays off, even with no departure yet, and can be switched back on', async () => {
    const t = await dailyTour({ bookAheadDays: 10 });
    await daily.fill([t.id]);
    const admin = await loginAs(ADMIN);

    // Day 3 exists (OPEN → CLOSED); day 30 is outside the window (a CLOSED placeholder is created).
    let res = await admin.post('/api/admin/schedules/availability').send({ tourPackageId: t.id, dates: [ymdIn(3), ymdIn(30)], available: false });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ changed: 2 });
    await daily.fill([t.id]);
    const day3 = await prisma.tourSchedule.findMany({ where: { tourPackageId: t.id, departureDate: addDays(today(), 3) } });
    expect(day3.map((r) => r.status)).toEqual(['CLOSED']);

    // The public site no longer offers day 3.
    const pub = await request(app).get(`/api/tours/${t.slug}/schedules`);
    expect(pub.body.data.map((s) => s.departureDate)).not.toContain(ymdIn(3));

    res = await admin.post('/api/admin/schedules/availability').send({ tourPackageId: t.id, dates: [ymdIn(3), ymdIn(31)], available: true });
    expect(res.status).toBe(200);
    const open = await prisma.tourSchedule.findMany({ where: { tourPackageId: t.id, departureDate: { in: [addDays(today(), 3), addDays(today(), 31)] } } });
    expect(open.map((r) => r.status)).toEqual(['OPEN', 'OPEN']);
    expect((await request(app).get(`/api/tours/${t.slug}/schedules`)).body.data.map((s) => s.departureDate)).toEqual(expect.arrayContaining([ymdIn(3), ymdIn(31)]));
  });

  test('past dates and bad input are refused', async () => {
    const admin = await loginAs(ADMIN);
    const t = await dailyTour();
    expect((await admin.post('/api/admin/schedules/availability').send({ tourPackageId: t.id, dates: [ymdOf(today())], available: false })).status).toBe(422);
    expect((await admin.post('/api/admin/schedules/availability').send({ tourPackageId: t.id, dates: [], available: false })).status).toBe(422);
    expect((await admin.post('/api/admin/schedules/availability').send({ tourPackageId: t.id, dates: ['2026-02-30'], available: false })).status).toBe(422);
  });

  test('customers book an automatic departure like any other; switching the tour off keeps booked days', async () => {
    const t = await dailyTour({ bookAheadDays: 5 });
    await daily.fill([t.id]);
    const [first] = await rowsOf(t.id);
    const booked = await request(app).post('/api/bookings').set('Idempotency-Key', require('crypto').randomUUID()).send(bookingBody(first, 2));
    expect(booked.status).toBe(201);

    const admin = await loginAs(ADMIN);
    // Turning "every day" off removes the unbooked automatic days, not the booked one.
    const res = await admin.patch(`/api/admin/tours/${t.id}`).send({ dailyDepartures: false });
    expect(res.status).toBe(200);
    expect(res.body.data.dailyDepartures).toBe(false);
    expect((await rowsOf(t.id)).map((r) => r.id)).toEqual([first.id]);
  });

  test('changing the pick-up time updates unbooked automatic days', async () => {
    const t = await dailyTour({ bookAheadDays: 4 });
    await daily.fill([t.id]);
    const admin = await loginAs(ADMIN);
    const res = await admin.patch(`/api/admin/tours/${t.id}`).send({ dailyDepartureTime: '06:45', bookAheadDays: 7 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ dailyDepartureTime: '06:45', bookAheadDays: 7 });
    expect(res.body.data).not.toHaveProperty('dailyCapacity');
    const rows = await rowsOf(t.id);
    expect(rows).toHaveLength(7);
    expect(new Set(rows.map((r) => r.departureTime))).toEqual(new Set(['06:45']));
  });

  test('calendar lists a month, and the departures list hides unbooked automatic days', async () => {
    const t = await dailyTour({ bookAheadDays: 3 });
    await daily.fill([t.id]);
    const admin = await loginAs(ADMIN);
    const month = ymdIn(1).slice(0, 7);
    const cal = await admin.get('/api/admin/schedules/calendar').query({ tourPackageId: t.id, month });
    expect(cal.status).toBe(200);
    expect(cal.body.data.length).toBeGreaterThan(0);
    expect(cal.body.data[0]).toMatchObject({ tourPackageId: t.id, status: 'OPEN', auto: true, reservations: 0 });
    expect((await admin.get('/api/admin/schedules/calendar').query({ month: '2026-13' })).status).toBe(422);

    const list = await admin.get('/api/admin/schedules').query({ tourPackageId: t.id });
    expect(list.body.data).toHaveLength(0);
    const all = await admin.get('/api/admin/schedules').query({ tourPackageId: t.id, all: true });
    expect(all.body.data).toHaveLength(3);

    // A date staff added by hand is hidden too until someone books it.
    const added = await admin.post('/api/admin/schedules').send({ tourPackageId: t.id, departureDate: ymdIn(10), departureTime: '09:00' });
    expect(added.status).toBe(201);
    expect((await admin.get('/api/admin/schedules').query({ tourPackageId: t.id })).body.data).toHaveLength(0);
    expect((await admin.get('/api/admin/schedules').query({ tourPackageId: t.id, all: true })).body.data).toHaveLength(4);
  });

  test('closing a date for all tours', async () => {
    const t = await dailyTour({ bookAheadDays: 3 });
    const admin = await loginAs(ADMIN);
    const far = ymdIn(250);
    const res = await admin.post('/api/admin/schedules/availability').send({ dates: [far], available: false });
    expect(res.status).toBe(200);
    const rows = await prisma.tourSchedule.findMany({ where: { departureDate: addDays(today(), 250) }, include: { tourPackage: { select: { status: true } } } });
    expect(rows.find((r) => r.tourPackageId === t.id)?.status).toBe('CLOSED');
    expect(rows.every((r) => r.status === 'CLOSED' && r.tourPackage.status === 'ACTIVE')).toBe(true);
    // Clean up the placeholders on the shared tours.
    await prisma.tourSchedule.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  });
});
