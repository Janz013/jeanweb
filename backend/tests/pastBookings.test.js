/** Deleting past reservations (ADMIN): list by date, tick, delete for good. */
const { request, app, prisma, ADMIN, loginAs, newStaff, newSchedule, bookingBody, payDeposit, flush, today, addDays, ymdOf } = require('./helpers');

let admin;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
});
afterAll(async () => {
  await flush();
  await prisma.$disconnect();
});

/** A website reservation, then moved into the past (as if its trip date went by). */
async function pastBooking(daysAgo, { pay = false } = {}) {
  const schedule = await newSchedule();
  const { id } = await book(schedule, { contact: { name: 'Old Guest', email: 'old.guest@e2e.example.com', phone: '09171234567' } });
  if (pay) await payDeposit(id);
  const date = addDays(today(), -daysAgo);
  await prisma.tourSchedule.update({ where: { id: schedule.id }, data: { departureDate: date } });
  await prisma.booking.update({ where: { id }, data: { travelDate: date } });
  return prisma.booking.findUnique({ where: { id } });
}

let seq = 0;
const book = async (schedule, extra) => {
  const res = await request(app).post('/api/bookings').set('Idempotency-Key', `past-${Date.now()}-${seq++}`).send(bookingBody(schedule, 2, extra));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data.booking;
};

const listFor = (from, to) => admin.get('/api/admin/past-reservations').query({ ...(from && { from: ymdOf(from) }), to: ymdOf(to) });

test('lists only past reservations between the chosen dates', async () => {
  const old = await pastBooking(40);
  const recent = await pastBooking(3);
  const future = await book(await newSchedule());

  const all = await listFor(null, addDays(today(), 30)); // a "To" in the future still lists only the past
  expect(all.status).toBe(200);
  const ids = all.body.data.items.map((b) => b.id);
  expect(ids).toEqual(expect.arrayContaining([old.id, recent.id]));
  expect(ids).not.toContain(future.id);

  const narrow = await listFor(addDays(today(), -10), addDays(today(), -1));
  const narrowIds = narrow.body.data.items.map((b) => b.id);
  expect(narrowIds).toContain(recent.id);
  expect(narrowIds).not.toContain(old.id);
  expect(narrow.body.data.items.find((b) => b.id === recent.id)).toMatchObject({ referenceNo: recent.referenceNo, contactName: 'Old Guest', numTravelers: 2, hasReview: false, payments: 0 });

  expect((await listFor(addDays(today(), -1), addDays(today(), -10))).status).toBe(400);
  expect((await admin.get('/api/admin/past-reservations')).status).toBe(422); // "To" is required
});

test('deletes the ticked past reservations with their travelers, history and payments, and keeps the review', async () => {
  const b = await pastBooking(20, { pay: true });
  const other = await pastBooking(21);
  await prisma.booking.update({ where: { id: b.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
  const review = await prisma.review.create({ data: { bookingId: b.id, tourPackageId: b.tourPackageId, reviewerName: 'Old Guest', rating: 5, comment: 'Great', status: 'APPROVED' } });
  await prisma.notification.create({ data: { userId: (await prisma.user.findFirstOrThrow({ where: { email: ADMIN.email } })).id, title: 'New reservation', message: 'x', link: `/admin/reservations/${b.id}` } });
  const seatsBefore = (await prisma.tourSchedule.findUnique({ where: { id: b.scheduleId } })).reservedSlots;
  expect(await prisma.manualPayment.count({ where: { bookingId: b.id } })).toBe(1);

  const listed = (await listFor(null, addDays(today(), -1))).body.data.items.find((x) => x.id === b.id);
  expect(listed).toMatchObject({ hasReview: true, payments: 1 });

  const res = await admin.post('/api/admin/past-reservations/delete').send({ ids: [b.id] });
  expect(res.status).toBe(200);
  expect(res.body.data).toMatchObject({ deleted: 1 });

  expect(await prisma.booking.findUnique({ where: { id: b.id } })).toBeNull();
  expect(await prisma.bookingGuest.count({ where: { bookingId: b.id } })).toBe(0);
  expect(await prisma.bookingStatusHistory.count({ where: { bookingId: b.id } })).toBe(0);
  expect(await prisma.manualPayment.count({ where: { bookingId: b.id } })).toBe(0);
  expect(await prisma.notification.count({ where: { link: `/admin/reservations/${b.id}` } })).toBe(0);
  // The review stays on the tour page.
  expect(await prisma.review.findUnique({ where: { id: review.id } })).toMatchObject({ bookingId: null, tourPackageId: b.tourPackageId, status: 'APPROVED' });
  expect((await prisma.tourSchedule.findUnique({ where: { id: b.scheduleId } })).reservedSlots).toBe(Math.max(0, seatsBefore - 2));
  // The one not ticked is still there.
  expect(await prisma.booking.findUnique({ where: { id: other.id } })).not.toBeNull();

  const log = await prisma.activityLog.findFirst({ where: { action: 'BOOKINGS_DELETED' }, orderBy: { id: 'desc' } });
  expect(log.details).toMatchObject({ count: 1, referenceNos: [b.referenceNo] });
});

test('a reservation that is not in the past stops the whole delete', async () => {
  const past = await pastBooking(5);
  const current = await book(await newSchedule());
  await prisma.booking.update({ where: { id: current.id }, data: { travelDate: today() } }); // today is not past yet
  const res = await admin.post('/api/admin/past-reservations/delete').send({ ids: [past.id, current.id] });
  expect(res.status).toBe(400);
  expect(await prisma.booking.findUnique({ where: { id: past.id } })).not.toBeNull();
  expect(await prisma.booking.findUnique({ where: { id: current.id } })).not.toBeNull();

  expect((await admin.post('/api/admin/past-reservations/delete').send({ ids: [] })).status).toBe(422);
  expect((await admin.post('/api/admin/past-reservations/delete').send({ ids: [999999999] })).status).toBe(404);
});

test('staff cannot list or delete', async () => {
  const past = await pastBooking(6);
  const staff = await newStaff();
  expect((await staff.get('/api/admin/past-reservations').query({ to: ymdOf(addDays(today(), -1)) })).status).toBe(403);
  expect((await staff.post('/api/admin/past-reservations/delete').send({ ids: [past.id] })).status).toBe(403);
  expect(await prisma.booking.findUnique({ where: { id: past.id } })).not.toBeNull();
});
