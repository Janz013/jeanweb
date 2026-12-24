/** The public Reviews page: approved reviews only, newest first, filterable by tour or van transfer. */
const { request, app, prisma, ADMIN, loginAs, seededPackage, unique, flush } = require('./helpers');

let admin;
let base;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
  base = await seededPackage();
});
afterAll(async () => {
  await flush();
  await prisma.$disconnect();
});

async function newTour(extra = {}) {
  const res = await admin.post('/api/admin/tours').send({ title: unique('Reviewed tour '), destinationId: base.destinationId, categoryId: base.categoryId, price: '1500', durationDays: 1, status: 'ACTIVE', ...extra });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data;
}
const review = (tourPackageId, data) => prisma.review.create({ data: { tourPackageId, reviewerName: unique('Guest '), rating: 5, status: 'APPROVED', ...data } });
const list = (query = {}) => request(app).get('/api/reviews').query(query);

test('lists approved reviews only, newest first, with the rating and the tours to filter by', async () => {
  const tour = await newTour();
  const van = await newTour({ kind: 'VAN', categoryId: null, routeFrom: 'Puerto Princesa', offersPrivate: true, privatePrice: '8000' });
  const hiddenTour = await newTour({ status: 'INACTIVE' });
  await review(tour.id, { rating: 4, comment: 'Great boat crew', createdAt: new Date(Date.now() - 60_000) });
  await review(tour.id, { rating: 2, status: 'PENDING', comment: 'Waiting for approval' });
  await review(tour.id, { rating: 1, status: 'HIDDEN', comment: 'Hidden by staff' });
  await review(van.id, { rating: 5, comment: 'Smooth van ride' });
  await review(hiddenTour.id, { comment: 'Tour no longer shown' });

  const one = await list({ tour: tour.slug });
  expect(one.status).toBe(200);
  expect(one.body.data.reviews.map((r) => r.comment)).toEqual(['Great boat crew']);
  expect(one.body.data.summary).toEqual({ average: 4, count: 1 });
  expect(one.body.meta).toMatchObject({ page: 1, total: 1 });

  const vans = await list({ tour: van.slug });
  expect(vans.body.data.reviews[0]).toMatchObject({ comment: 'Smooth van ride', tourPackage: { slug: van.slug, kind: 'VAN' } });

  const all = await list({ limit: 100 });
  const comments = all.body.data.reviews.map((r) => r.comment);
  expect(comments).toEqual(expect.arrayContaining(['Great boat crew', 'Smooth van ride']));
  for (const hidden of ['Waiting for approval', 'Hidden by staff', 'Tour no longer shown']) expect(comments).not.toContain(hidden);
  // Newest first.
  expect(comments.indexOf('Smooth van ride')).toBeLessThan(comments.indexOf('Great boat crew'));
  const slugs = all.body.data.tours.map((t) => t.slug);
  expect(slugs).toEqual(expect.arrayContaining([tour.slug, van.slug]));
  expect(slugs).not.toContain(hiddenTour.slug);
  expect(all.body.data.tours.find((t) => t.slug === tour.slug).count).toBe(1);
  // Nothing private is shown.
  expect(all.body.data.reviews[0]).not.toHaveProperty('status');
  expect(all.body.data.reviews[0]).not.toHaveProperty('bookingReference');

  expect((await list({ tour: 'not a slug!' })).status).toBe(422);
});
