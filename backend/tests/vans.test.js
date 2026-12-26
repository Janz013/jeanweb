/** Van transfers: the same packages as tours, with a route, a travel time and several departures a day. */
const crypto = require('crypto');
const { request, app, prisma, ADMIN, loginAs, seededPackage, bookingBody, unique, flush, today, addDays, ymdOf } = require('./helpers');

let admin;
let base;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
  base = await seededPackage();
});
afterAll(async () => {
  await flush(); // reservation notifications run in the background
  await prisma.$disconnect();
});

const vanBody = (extra = {}) => ({
  kind: 'VAN',
  title: unique('Van to El Nido '),
  destinationId: base.destinationId,
  price: '600',
  durationDays: 1,
  offersJoiners: true,
  offersPrivate: true,
  privatePrice: '8000',
  maxTravelersPerBooking: 12,
  routeFrom: 'Puerto Princesa',
  travelTime: 'About 5–6 hours',
  dailyDepartures: true,
  dailyDepartureTimes: ['10:00', '07:00', '07:00'],
  bookAheadDays: 7,
  status: 'ACTIVE',
  ...extra,
});

async function createVan(extra) {
  const res = await admin.post('/api/admin/tours').send(vanBody(extra));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data;
}

const book = (body) => request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(body);

describe('Saving a van transfer', () => {
  test('needs no category, keeps the route and travel time, and sorts its departure times', async () => {
    const v = await createVan();
    expect(v).toMatchObject({ kind: 'VAN', categoryId: null, routeFrom: 'Puerto Princesa', travelTime: 'About 5–6 hours', durationDays: 1, dailyDepartureTimes: ['07:00', '10:00'] });
    expect(v.category).toBeUndefined();
  });

  test('a tour still needs a category, and only vans leave several times a day', async () => {
    const noCategory = await admin.post('/api/admin/tours').send({ title: unique('Tour '), destinationId: base.destinationId, price: '1000', durationDays: 1 });
    expect(noCategory.status).toBe(422);
    expect(noCategory.body.errors[0].field).toBe('categoryId');
    const severalTimes = await admin.post('/api/admin/tours').send({ title: unique('Tour '), destinationId: base.destinationId, categoryId: base.categoryId, price: '1000', durationDays: 1, dailyDepartureTimes: ['07:00', '09:00'] });
    expect(severalTimes.status).toBe(422);
    expect((await admin.post('/api/admin/tours').send(vanBody({ dailyDepartureTimes: ['7am'] }))).status).toBe(422);
  });

  test('the admin list can show vans only', async () => {
    const v = await createVan();
    const vans = (await admin.get('/api/admin/tours').query({ kind: 'VAN', limit: 100 })).body.data;
    expect(vans.map((t) => t.id)).toContain(v.id);
    expect(vans.every((t) => t.kind === 'VAN')).toBe(true);
    const tours = (await admin.get('/api/admin/tours').query({ kind: 'TOUR', limit: 100 })).body.data;
    expect(tours.map((t) => t.id)).not.toContain(v.id);
  });
});

describe('On the website', () => {
  test('vans are listed on their own, not with the tours or on destination pages', async () => {
    const v = await createVan();
    const tours = (await request(app).get('/api/tours').query({ limit: 100 })).body.data;
    expect(tours.map((t) => t.slug)).not.toContain(v.slug);
    const vans = (await request(app).get('/api/tours').query({ kind: 'VAN', limit: 100 })).body.data;
    expect(vans.find((t) => t.slug === v.slug)).toMatchObject({ kind: 'VAN', routeFrom: 'Puerto Princesa', travelTime: 'About 5–6 hours' });
    const dest = (await request(app).get(`/api/destinations/${(await prisma.destination.findUnique({ where: { id: base.destinationId } })).slug}`)).body.data;
    expect(dest.packages.map((t) => t.slug)).not.toContain(v.slug);
  });

  test('the card lists every departure time of the day', async () => {
    const v = await createVan();
    const card = async (q = {}) => (await request(app).get('/api/tours').query({ kind: 'VAN', limit: 100, ...q })).body.data.find((t) => t.slug === v.slug);
    const first = await card();
    expect(first.departureTimes).toEqual(['07:00', '10:00']);

    // A trip switched off on the next date is not listed for that date.
    const next = await prisma.tourSchedule.findFirst({ where: { tourPackageId: v.id, departureDate: addDays(today(), 1), departureTime: '10:00' } });
    await prisma.tourSchedule.update({ where: { id: next.id }, data: { status: 'CLOSED' } });
    expect((await card()).departureTimes).toEqual(['07:00']);
    // Searching another date shows that date's times.
    expect((await card({ date: ymdOf(addDays(today(), 2)) })).departureTimes).toEqual(['07:00', '10:00']);

    // No open dates at all: the van's usual daily times.
    await prisma.tourSchedule.updateMany({ where: { tourPackageId: v.id }, data: { status: 'CLOSED' } });
    expect((await card()).departureTimes).toEqual(['07:00', '10:00']);
  });

  test('each day has a departure at every time', async () => {
    const v = await createVan();
    const detail = (await request(app).get(`/api/tours/${v.slug}`)).body.data;
    const tomorrow = ymdOf(addDays(today(), 1));
    expect(detail.schedules.filter((s) => s.departureDate === tomorrow).map((s) => s.departureTime)).toEqual(['07:00', '10:00']);
    expect(detail.schedules).toHaveLength(14); // 7 days × 2 times
  });

  test('back to one time a day: one departure per date, at that time', async () => {
    const v = await createVan();
    const res = await admin.patch(`/api/admin/tours/${v.id}`).send({ dailyDepartureTimes: ['08:00'] });
    expect(res.status).toBe(200);
    const rows = await prisma.tourSchedule.findMany({ where: { tourPackageId: v.id, status: 'OPEN' } });
    expect(rows).toHaveLength(7);
    expect(new Set(rows.map((r) => r.departureTime))).toEqual(new Set(['08:00']));
    expect(new Set(rows.map((r) => ymdOf(r.departureDate))).size).toBe(7);
  });
});

describe('Reserving a van', () => {
  test('a private van is one price for the whole van; a shared van is per person', async () => {
    const v = await createVan();
    const [s1, s2] = await prisma.tourSchedule.findMany({ where: { tourPackageId: v.id }, orderBy: [{ departureDate: 'asc' }, { departureTime: 'asc' }], take: 2 });

    const priv = await book(bookingBody(s1, 5, { tourType: 'PRIVATE' }));
    expect(priv.status).toBe(201);
    expect(priv.body.data.booking).toMatchObject({ tourType: 'PRIVATE', perVehicle: true, unitPrice: '8000.00', totalAmount: '8000.00', numTravelers: 5 });

    const shared = await book(bookingBody(s2, 3, { tourType: 'JOINERS' }));
    expect(shared.status).toBe(201);
    expect(shared.body.data.booking).toMatchObject({ tourType: 'JOINERS', perVehicle: false, unitPrice: '600.00', totalAmount: '1800.00' });

    // No more passengers than the van's seats.
    expect((await book(bookingBody(s1, 13, { tourType: 'PRIVATE' }))).status).toBe(422);
  });

  test('a private tour is still priced per person', async () => {
    const t = await admin.post('/api/admin/tours').send({ title: unique('Private tour '), destinationId: base.destinationId, categoryId: base.categoryId, price: '1000', durationDays: 1, offersPrivate: true, privatePrice: '3000', status: 'ACTIVE', dailyDepartures: false });
    expect(t.status).toBe(201);
    const s = await prisma.tourSchedule.create({ data: { tourPackageId: t.body.data.id, departureDate: addDays(today(), 5), departureTime: '07:00', maxCapacity: 20 } });
    const res = await book(bookingBody(s, 2, { tourType: 'PRIVATE' }));
    expect(res.body.data.booking).toMatchObject({ perVehicle: false, totalAmount: '6000.00' });
  });
});
