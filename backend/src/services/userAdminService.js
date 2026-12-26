/** Customers (people who booked, by email) and staff accounts for the admin dashboard. */
const bcrypt = require('bcrypt');
const env = require('../config/env');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { D } = require('../utils/money');
const { paginate, pageMeta } = require('../utils/pagination');
const activity = require('./activityLogService');

// ─────────────────────────────── Customers ───────────────────────────────
// There are no customer accounts. A "customer" is everyone who booked with the same email address.

// Reservations whose personal details were erased no longer belong to a customer.
const searchWhere = (q) => ({ personalDataErasedAt: null, contactEmail: { not: null }, ...(q ? { OR: [{ contactName: { contains: q } }, { contactEmail: { contains: q } }, { contactPhone: { contains: q } }] } : {}) });

/** People who booked, grouped by email (latest name/phone shown), newest activity first. */
async function listCustomers(q) {
  const pg = paginate(q, 20);
  const where = searchWhere(q.q);
  const [groups, all] = await Promise.all([
    prisma.booking.groupBy({
      by: ['contactEmail'],
      where,
      _count: { _all: true },
      _sum: { amountPaid: true },
      _max: { createdAt: true },
      orderBy: { _max: { createdAt: 'desc' } },
      skip: pg.skip,
      take: pg.take,
    }),
    prisma.booking.groupBy({ by: ['contactEmail'], where }),
  ]);
  const latest = await prisma.booking.findMany({
    where: { contactEmail: { in: groups.map((g) => g.contactEmail) } },
    select: { contactEmail: true, contactName: true, contactPhone: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  const info = new Map();
  for (const l of latest) if (!info.has(l.contactEmail)) info.set(l.contactEmail, l);
  return {
    items: groups.map((g) => ({
      email: g.contactEmail,
      name: info.get(g.contactEmail)?.contactName ?? null,
      phone: info.get(g.contactEmail)?.contactPhone ?? null,
      bookingCount: g._count._all,
      totalPaid: D(g._sum.amountPaid).toFixed(2),
      lastBookingAt: g._max.createdAt,
    })),
    meta: pageMeta(pg, all.length),
  };
}

/** One customer (by email) with their reservation history. */
async function getCustomer(email) {
  const bookings = await prisma.booking.findMany({
    where: { contactEmail: email, personalDataErasedAt: null },
    include: { tourPackage: { select: { id: true, title: true, slug: true } }, schedule: true },
    orderBy: { createdAt: 'desc' },
  });
  if (!bookings.length) throw ApiError.notFound('No reservations found for this email');
  const totalPaid = bookings.reduce((sum, b) => sum.add(D(b.amountPaid)), D(0));
  return {
    email,
    name: bookings[0].contactName,
    phone: bookings[0].contactPhone,
    bookingCount: bookings.length,
    totalPaid: totalPaid.toFixed(2),
    bookings: bookings.map((b) => s.booking(b, { admin: true })),
  };
}

// ─────────────────────────────── Staff (ADMIN only) ───────────────────────────────

async function listStaff() {
  const rows = await prisma.user.findMany({ where: { role: { name: { in: ['ADMIN', 'STAFF'] } } }, include: { role: true }, orderBy: [{ roleId: 'asc' }, { firstName: 'asc' }] });
  return rows.map(s.user);
}

async function createStaff(data, req) {
  if (await prisma.user.findUnique({ where: { email: data.email } })) throw ApiError.conflict('An account with this email already exists');
  const role = await prisma.role.findUniqueOrThrow({ where: { name: data.role } });
  const u = await prisma.user.create({
    data: { roleId: role.id, firstName: data.firstName, lastName: data.lastName, email: data.email, phone: data.phone || null, passwordHash: await bcrypt.hash(data.password, env.BCRYPT_SALT_ROUNDS) },
    include: { role: true },
  });
  await activity.log(req, 'STAFF_CREATED', 'User', u.id, { email: u.email, role: data.role });
  return s.user(u);
}

async function activeAdminCount() {
  return prisma.user.count({ where: { status: 'ACTIVE', role: { name: 'ADMIN' } } });
}

async function updateStaff(id, data, req) {
  const u = await prisma.user.findFirst({ where: { id, role: { name: { in: ['ADMIN', 'STAFF'] } } }, include: { role: true } });
  if (!u) throw ApiError.notFound('Staff account not found');
  if (id === req.user.id && (data.status && data.status !== 'ACTIVE' || data.role && data.role !== u.role.name)) {
    throw ApiError.conflict('You cannot change your own role or deactivate your own account');
  }
  const losingAdmin = u.role.name === 'ADMIN' && u.status === 'ACTIVE' && ((data.role && data.role !== 'ADMIN') || (data.status && data.status !== 'ACTIVE'));
  if (losingAdmin && (await activeAdminCount()) <= 1) throw ApiError.conflict('There must always be at least one active admin');

  const patch = {};
  for (const k of ['firstName', 'lastName', 'phone', 'status']) if (data[k] !== undefined) patch[k] = data[k] || (k === 'phone' ? null : data[k]);
  if (data.role) patch.roleId = (await prisma.role.findUniqueOrThrow({ where: { name: data.role } })).id;
  if (data.password) patch.passwordHash = await bcrypt.hash(data.password, env.BCRYPT_SALT_ROUNDS);
  if (data.role || data.password || (data.status && data.status !== 'ACTIVE')) patch.tokenVersion = { increment: 1 };
  const updated = await prisma.user.update({ where: { id }, data: patch, include: { role: true } });
  await activity.log(req, 'STAFF_UPDATED', 'User', id, { email: u.email, ...data, password: data.password ? '(changed)' : undefined });
  return s.user(updated);
}

module.exports = { listCustomers, getCustomer, listStaff, createStaff, updateStaff };
