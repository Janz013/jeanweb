/** Admin dashboard overview. Revenue = recorded (non-voided) manual payments minus refunds. */
const prisma = require('../config/prisma');
const s = require('../utils/serializers');
const { D } = require('../utils/money');
const { today, addDays, localYmd, ymdOf } = require('../utils/dates');

const ACTIVE = ['PENDING', 'CONFIRMED', 'COMPLETED'];

async function netRevenue(where = {}) {
  const [p, r] = await Promise.all([
    prisma.manualPayment.aggregate({ where: { ...where, voidedAt: null, type: 'PAYMENT' }, _sum: { amount: true } }),
    prisma.manualPayment.aggregate({ where: { ...where, voidedAt: null, type: 'REFUND' }, _sum: { amount: true } }),
  ]);
  return D(p._sum.amount).sub(D(r._sum.amount));
}

async function overview() {
  const t = today();
  const ymd = localYmd();
  const monthStart = new Date(`${ymd.slice(0, 7)}-01T00:00:00.000Z`);
  const twelveMonthsAgo = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() - 11, 1));

  const [
    statusCounts, customerEmails, packages, destinations, revenueAll, revenueMonth,
    outstandingRows, recent, popular, upcoming, monthlyBookings, monthlyRevenue, newInquiries, pendingReviews,
  ] = await Promise.all([
    prisma.booking.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.booking.groupBy({ by: ['contactEmail'] }), // customers = distinct booking emails
    prisma.tourPackage.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.destination.groupBy({ by: ['status'], _count: { _all: true } }),
    netRevenue(),
    netRevenue({ paymentDate: { gte: monthStart } }),
    prisma.booking.findMany({ where: { status: { in: ACTIVE }, amountPaid: { lt: prisma.booking.fields.totalAmount } }, select: { totalAmount: true, amountPaid: true } }),
    prisma.booking.findMany({ include: { tourPackage: { select: { id: true, title: true, slug: true, coverImageUrl: true } }, schedule: true }, orderBy: { createdAt: 'desc' }, take: 8 }),
    prisma.booking.groupBy({ by: ['tourPackageId'], where: { status: { in: ACTIVE } }, _count: { _all: true }, _sum: { numTravelers: true, totalAmount: true }, orderBy: { _count: { tourPackageId: 'desc' } }, take: 5 }),
    prisma.tourSchedule.findMany({
      where: { status: 'OPEN', departureDate: { gte: t, lte: addDays(t, 7) } },
      include: { tourPackage: { select: { id: true, title: true, slug: true, coverImageUrl: true } } },
      orderBy: [{ departureDate: 'asc' }, { departureTime: 'asc' }],
      take: 10,
    }),
    prisma.$queryRaw`
      SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL 8 HOUR), '%Y-%m') AS month,
             COUNT(*) AS bookings,
             SUM(CASE WHEN status IN ('PENDING','CONFIRMED','COMPLETED') THEN num_travelers ELSE 0 END) AS travelers
        FROM bookings WHERE created_at >= ${twelveMonthsAgo}
       GROUP BY month ORDER BY month`,
    prisma.$queryRaw`
      SELECT DATE_FORMAT(payment_date, '%Y-%m') AS month,
             SUM(CASE WHEN type = 'PAYMENT' THEN amount ELSE -amount END) AS net
        FROM manual_payments WHERE voided_at IS NULL AND payment_date >= ${twelveMonthsAgo}
       GROUP BY month ORDER BY month`,
    prisma.inquiry.count({ where: { status: 'NEW', archivedAt: null } }),
    prisma.review.count({ where: { status: 'PENDING' } }),
  ]);

  const byStatus = Object.fromEntries(statusCounts.map((c) => [c.status, c._count._all]));
  const countOf = (groups) => ({ total: groups.reduce((n, g) => n + g._count._all, 0), active: groups.find((g) => g.status === 'ACTIVE')?._count._all ?? 0 });
  const pkgTitles = new Map(
    (await prisma.tourPackage.findMany({ where: { id: { in: popular.map((p) => p.tourPackageId) } }, select: { id: true, title: true, slug: true, coverImageUrl: true } })).map((p) => [p.id, p])
  );

  // 12-month series with zero-filled gaps.
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(twelveMonthsAgo.getUTCFullYear(), twelveMonthsAgo.getUTCMonth() + i, 1));
    return d.toISOString().slice(0, 7);
  });
  const bMap = new Map(monthlyBookings.map((r) => [r.month, r]));
  const rMap = new Map(monthlyRevenue.map((r) => [r.month, r]));

  return {
    reservations: {
      total: Object.values(byStatus).reduce((a, b) => a + b, 0),
      pending: byStatus.PENDING ?? 0,
      confirmed: byStatus.CONFIRMED ?? 0,
      completed: byStatus.COMPLETED ?? 0,
      cancelled: byStatus.CANCELLED ?? 0,
      rejected: byStatus.REJECTED ?? 0,
    },
    customers: customerEmails.length,
    tourPackages: countOf(packages),
    destinations: countOf(destinations),
    revenue: {
      total: revenueAll.toFixed(2),
      thisMonth: revenueMonth.toFixed(2),
      outstanding: outstandingRows.reduce((sum, b) => sum.add(D(b.totalAmount).sub(b.amountPaid)), D(0)).toFixed(2),
      note: 'Based on payments recorded manually by staff (no online payments).',
    },
    attention: {
      pendingReservations: byStatus.PENDING ?? 0,
      newInquiries,
      pendingReviews,
      paymentClaims: await prisma.booking.count({ where: { paymentClaimedAt: { not: null } } }),
      cancelRequests: await prisma.booking.count({ where: { cancelRequestedAt: { not: null } } }),
    },
    recentBookings: recent.map((b) => s.booking(b, { admin: true })),
    popularPackages: popular.map((p) => ({
      tourPackage: pkgTitles.get(p.tourPackageId) ?? { id: p.tourPackageId },
      bookings: p._count._all,
      travelers: p._sum.numTravelers ?? 0,
      bookingValue: D(p._sum.totalAmount).toFixed(2),
    })),
    upcomingDepartures: upcoming.map((u) => s.schedule(u)),
    monthly: months.map((m) => ({
      month: m,
      bookings: Number(bMap.get(m)?.bookings ?? 0),
      travelers: Number(bMap.get(m)?.travelers ?? 0),
      revenue: D(rMap.get(m)?.net ?? 0).toFixed(2),
    })),
    generatedAt: new Date().toISOString(),
    today: ymdOf(t),
  };
}

module.exports = { overview, netRevenue };
