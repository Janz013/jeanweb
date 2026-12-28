const crypto = require('crypto');
const { request, app, prisma, seededPackage, newSchedule, bookingBody, unique } = require('./helpers');

afterAll(() => prisma.$disconnect());

describe('Public catalogue', () => {
  test('lists the seeded tour with price, destination, category and next departure', async () => {
    const res = await request(app).get('/api/tours');
    expect(res.status).toBe(200);
    const tour = res.body.data.find((t) => t.slug === 'underground-river-tour');
    expect(tour).toMatchObject({ title: 'Underground River Tour', price: '2500.00', durationDays: 1 });
    expect(tour.destination.slug).toBe('puerto-princesa');
    expect(tour.category.slug).toBe('puerto-princesa-tours');
    expect(tour.nextDeparture).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.body.meta).toMatchObject({ page: 1, total: expect.any(Number) });
  });

  test('filters: search, destination, category, price and duration', async () => {
    const hit = (q) => request(app).get('/api/tours').query(q).then((r) => r.body.data.map((t) => t.slug));
    expect(await hit({ q: 'underground' })).toContain('underground-river-tour');
    expect(await hit({ q: 'zzz-no-match' })).toEqual([]);
    expect(await hit({ destination: 'puerto-princesa' })).toContain('underground-river-tour');
    expect(await hit({ category: 'puerto-princesa-tours' })).toContain('underground-river-tour');
    expect(await hit({ minPrice: 2000, maxPrice: 3000 })).toContain('underground-river-tour');
    expect(await hit({ maxPrice: 1000 })).not.toContain('underground-river-tour');
    expect(await hit({ minDays: 2 })).not.toContain('underground-river-tour');
    expect(await hit({ available: true })).toContain('underground-river-tour');
  });

  test('invalid filter values are rejected with 422', async () => {
    const res = await request(app).get('/api/tours').query({ minPrice: 'cheap', sort: 'random' });
    expect(res.status).toBe(422);
  });

  test('tour detail has gallery, inclusions, itinerary, requirements, schedules without seat counts', async () => {
    const res = await request(app).get('/api/tours/underground-river-tour');
    expect(res.status).toBe(200);
    const t = res.body.data;
    expect(t.inclusions).toHaveLength(10);
    expect(t.inclusions).toContain('Buffet Lunch');
    expect(t.itinerary[0].dayNumber).toBe(1);
    expect(t.travelRequirements).toMatch(/valid ID/);
    expect(t.schedules.length).toBeGreaterThan(0);
    expect(t.schedules[0]).toMatchObject({ departureDate: expect.any(String), price: '2500.00' });
    expect(t.schedules[0]).not.toHaveProperty('availableSlots');
    expect(JSON.stringify(t)).not.toMatch(/coverPublicId/);
  });

  test('schedule price override is shown on the calendar', async () => {
    const sch = await newSchedule({ daysAhead: 40, price: '2999.00' });
    // Ask for that day only: the shared test tour has many departures from other tests.
    const day = sch.departureDate.toISOString().slice(0, 10);
    const res = await request(app).get('/api/tours/underground-river-tour/schedules').query({ from: day, to: day });
    const row = res.body.data.find((x) => x.id === sch.id);
    expect(row.price).toBe('2999.00');
  });

  test('archived tours are hidden from the public site (list and detail)', async () => {
    const pkg = await seededPackage();
    await prisma.tourPackage.update({ where: { id: pkg.id }, data: { status: 'ARCHIVED' } });
    try {
      expect((await request(app).get('/api/tours/underground-river-tour')).status).toBe(404);
      const list = await request(app).get('/api/tours');
      expect(list.body.data.map((t) => t.slug)).not.toContain('underground-river-tour');
    } finally {
      await prisma.tourPackage.update({ where: { id: pkg.id }, data: { status: 'ACTIVE' } });
    }
  });

  test('destinations list and detail (with its tours)', async () => {
    const list = await request(app).get('/api/destinations');
    expect(list.body.data.find((d) => d.slug === 'puerto-princesa')).toMatchObject({ name: 'Puerto Princesa', packageCount: expect.any(Number) });
    const detail = await request(app).get('/api/destinations/puerto-princesa');
    expect(detail.status).toBe(200);
    expect(detail.body.data.packages.map((p) => p.slug)).toContain('underground-river-tour');
    expect((await request(app).get('/api/destinations/nowhere')).status).toBe(404);
  });

  test('destination cards carry up to 5 extra photos, in order, for the slideshow', async () => {
    const d = await prisma.destination.findFirst({ where: { slug: 'puerto-princesa' } });
    const made = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        prisma.destinationImage.create({ data: { destinationId: d.id, url: `https://res.cloudinary.com/demo/image/upload/cycle-${i}.jpg`, publicId: `test/cycle-${i}`, sortOrder: 100 + i } }),
      ),
    );
    try {
      const card = (await request(app).get('/api/destinations')).body.data.find((x) => x.slug === 'puerto-princesa');
      expect(card.images.length).toBeLessThanOrEqual(5);
      const ours = card.images.map((im) => im.url).filter((u) => u.includes('/cycle-'));
      expect(ours).toEqual([...ours].sort());
      // Photos of its own tours come along too (covers first), and only from visible tours.
      const tour = await prisma.tourPackage.findFirst({ where: { slug: 'underground-river-tour' } });
      expect(Array.isArray(card.tourPhotos)).toBe(true);
      if (tour.coverImageUrl) expect(card.tourPhotos).toContain(tour.coverImageUrl);
      expect(card.tourPhotos.length).toBeLessThanOrEqual(6);
      const home = (await request(app).get('/api/home')).body.data.featuredDestinations;
      for (const x of home) expect(Array.isArray(x.images)).toBe(true);
    } finally {
      await prisma.destinationImage.deleteMany({ where: { id: { in: made.map((m) => m.id) } } });
    }
  });

  test('categories, gallery and homepage aggregate', async () => {
    expect((await request(app).get('/api/categories')).body.data.map((c) => c.slug)).toContain('puerto-princesa-tours');
    const g = await request(app).get('/api/gallery');
    expect(g.status).toBe(200);
    expect(g.body.data).toHaveProperty('items');
    expect(g.body.data).toHaveProperty('groups');
    const home = await request(app).get('/api/home');
    expect(home.body.data).toHaveProperty('featuredTours');
    expect(home.body.data.settings.company.name).toMatch(/Travel and Tours/);
  });

  test('popular tours are the most availed: rejected and cancelled reservations do not count, featured only breaks ties', async () => {
    const base = await seededPackage();
    const tour = (extra) =>
      prisma.tourPackage.create({ data: { destinationId: base.destinationId, categoryId: base.categoryId, title: unique('Popular '), slug: unique('popular-'), price: '1000.00', durationDays: 1, status: 'ACTIVE', dailyDepartures: false, ...extra } });
    const book = async (t, n) => {
      const sch = await newSchedule({ packageId: t.id, daysAhead: 25 });
      const ids = [];
      for (let i = 0; i < n; i++) {
        const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 1));
        expect(res.status).toBe(201);
        ids.push(res.body.data.booking.id);
      }
      return ids;
    };
    const booked = await tour({ isFeatured: false });
    const cancelledOnly = await tour({ isFeatured: true });
    await book(booked, 2);
    const gone = await book(cancelledOnly, 3);
    await prisma.booking.updateMany({ where: { id: { in: gone } }, data: { status: 'CANCELLED' } });

    const order = (await request(app).get('/api/tours').query({ sort: 'popular', limit: 50 })).body.data.map((t) => t.id);
    expect(order.indexOf(booked.id)).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(booked.id)).toBeLessThan(order.indexOf(cancelledOnly.id));
    const home = (await request(app).get('/api/home')).body.data.popularTours.map((t) => t.id);
    expect(home.length).toBeLessThanOrEqual(8);
    if (home.includes(cancelledOnly.id)) expect(home.indexOf(booked.id)).toBeLessThan(home.indexOf(cancelledOnly.id));
  });

  test('public settings expose only whitelisted keys', async () => {
    await prisma.websiteSetting.upsert({ where: { key: 'internal_secret' }, update: {}, create: { key: 'internal_secret', value: { x: 1 } } });
    const res = await request(app).get('/api/settings/public');
    expect(res.body.data).toHaveProperty('payment_instructions');
    expect(res.body.data).not.toHaveProperty('internal_secret');
    await prisma.websiteSetting.delete({ where: { key: 'internal_secret' } });
  });
});
