const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/config/prisma');
const mailer = require('../src/config/mailer');
const { dateOnly, today, addDays, ymdOf } = require('../src/utils/dates');

const ADMIN = { email: 'admin@test.local', password: 'Admin12345' };

let seq = 0;
const unique = (prefix = 'x') => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;

/** A supertest agent that keeps cookies (a logged-in browser). */
async function loginAs({ email, password }) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

/** Creates a user directly in the DB (there is no public sign-up). */
async function createUser(roleName, { password = 'Staff12345', ...data } = {}) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const bcrypt = require('bcrypt');
  const user = await prisma.user.create({
    data: { roleId: role.id, email: `${unique(roleName.toLowerCase())}@test.local`, firstName: roleName === 'STAFF' ? 'Staff' : 'Test', lastName: roleName === 'STAFF' ? 'Member' : 'Customer', passwordHash: await bcrypt.hash(password, 4), ...data },
  });
  return { user, password };
}

/** A logged-in STAFF member: { agent, user, password }. */
async function newStaffUser() {
  const { user, password } = await createUser('STAFF');
  return { agent: await loginAs({ email: user.email, password }), user, password };
}

/** Logged-in STAFF agent (shortcut). */
async function newStaff() {
  return (await newStaffUser()).agent;
}

/** Seeded Underground River package. */
const seededPackage = () => prisma.tourPackage.findUniqueOrThrow({ where: { slug: 'underground-river-tour' } });

/** A fresh OPEN schedule (own capacity) so tests don't interfere with each other. */
async function newSchedule({ capacity = 10, daysAhead = 10, price = null, packageId } = {}) {
  const pkg = packageId ? { id: packageId } : await seededPackage();
  return prisma.tourSchedule.create({
    data: { tourPackageId: pkg.id, departureDate: addDays(today(), daysAhead), departureTime: '07:00', maxCapacity: capacity, priceOverride: price },
  });
}

const travelers = (n) => Array.from({ length: n }, (_, i) => ({ fullName: `Traveler ${i + 1}`, nationality: 'Filipino' }));

function bookingBody(schedule, n = 2, extra = {}) {
  return {
    scheduleId: schedule.id,
    numTravelers: n,
    travelers: travelers(n),
    contact: { name: 'Juan Dela Cruz', email: 'juan@example.com', phone: '09171234567' },
    acceptTerms: true,
    ...extra,
  };
}

/** Captures emails sent during a test. */
function captureEmails() {
  const sent = [];
  const spy = jest.spyOn(mailer, 'sendMail').mockImplementation(async (msg) => {
    sent.push(msg);
    return { messageId: 'test' };
  });
  return { sent, restore: () => spy.mockRestore() };
}

/** Wait for fire-and-forget work (emails/notifications) to finish. */
const flush = () => new Promise((r) => setTimeout(r, 150));

/** Records the 50% deposit straight in the database (a reservation needs it before it is confirmed). */
async function payDeposit(bookingId) {
  const { depositDue } = require('../src/utils/deposit');
  const { recompute } = require('../src/services/paymentService');
  const b = await prisma.booking.findUnique({ where: { id: bookingId } });
  const due = depositDue(b);
  if (due.lte(0)) return;
  const user = await prisma.user.findFirstOrThrow({ where: { email: ADMIN.email } });
  await prisma.manualPayment.create({ data: { bookingId, type: 'PAYMENT', amount: due, method: 'CASH', paymentDate: today(), recordedById: user.id } });
  await prisma.$transaction((tx) => recompute(tx, bookingId));
}

/** The deposit for every tour of a cart reservation. */
async function payTripDeposit(tripId) {
  const rows = await prisma.booking.findMany({ where: { tripId }, select: { id: true } });
  for (const r of rows) await payDeposit(r.id);
}

module.exports = { request, app, prisma, ADMIN, unique, loginAs, createUser, newStaffUser, newStaff, seededPackage, newSchedule, travelers, bookingBody, captureEmails, flush, dateOnly, today, addDays, ymdOf, payDeposit, payTripDeposit };
