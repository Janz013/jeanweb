/** Reservation management for staff: search/filter, details, notes, printable slip. */
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { dateOnly, ymdOf } = require('../utils/dates');
const { paginate, pageMeta } = require('../utils/pagination');
const pdf = require('../utils/pdf');
const activity = require('./activityLogService');

const userSel = { select: { id: true, firstName: true, lastName: true, email: true } };

const DETAIL_INCLUDE = {
  tourPackage: { include: { destination: { select: { name: true, slug: true } } } },
  schedule: true,
  guests: { orderBy: [{ isLead: 'desc' }, { id: 'asc' }] },
  payments: { orderBy: [{ paymentDate: 'asc' }, { id: 'asc' }], include: { recordedBy: userSel, updatedBy: userSel, voidedBy: userSel } },
  statusHistory: { orderBy: { createdAt: 'asc' }, include: { changedBy: userSel } },
  review: { select: { id: true } },
  trip: { select: { referenceNo: true } },
};

const SORTS = {
  newest: [{ createdAt: 'desc' }],
  oldest: [{ createdAt: 'asc' }],
  travel_asc: [{ travelDate: 'asc' }, { createdAt: 'asc' }],
  travel_desc: [{ travelDate: 'desc' }, { createdAt: 'desc' }],
};

function buildWhere(q) {
  const and = [];
  if (q.q) {
    and.push({ OR: [{ referenceNo: { contains: q.q } }, { contactName: { contains: q.q } }, { contactEmail: { contains: q.q } }, { contactPhone: { contains: q.q } }, { trip: { referenceNo: { contains: q.q } } }] });
  }
  if (q.status) and.push({ status: q.status });
  if (q.paymentStatus) and.push({ paymentStatus: q.paymentStatus });
  if (q.tourPackageId) and.push({ tourPackageId: q.tourPackageId });
  if (q.scheduleId) and.push({ scheduleId: q.scheduleId });
  if (q.contactEmail) and.push({ contactEmail: q.contactEmail });
  if (q.flag === 'payment_claim') and.push({ paymentClaimedAt: { not: null } });
  if (q.flag === 'cancel_request') and.push({ cancelRequestedAt: { not: null } });
  if (q.flag === 'transferred') and.push({ transferredTo: { not: null } });
  if (q.travelFrom || q.travelTo) and.push({ travelDate: { ...(q.travelFrom && { gte: dateOnly(q.travelFrom) }), ...(q.travelTo && { lte: dateOnly(q.travelTo) }) } });
  if (q.createdFrom || q.createdTo) {
    and.push({ createdAt: { ...(q.createdFrom && { gte: new Date(`${q.createdFrom}T00:00:00+08:00`) }), ...(q.createdTo && { lte: new Date(`${q.createdTo}T23:59:59.999+08:00`) }) } });
  }
  return and.length ? { AND: and } : {};
}

async function list(q) {
  const pg = paginate(q, 20);
  const where = buildWhere(q);
  const [rows, total, counts] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: { tourPackage: { select: { id: true, title: true, slug: true } }, schedule: true },
      orderBy: SORTS[q.sort] ?? SORTS.newest,
      skip: pg.skip,
      take: pg.take,
    }),
    prisma.booking.count({ where }),
    prisma.booking.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  return {
    items: rows.map((b) => s.booking(b, { admin: true })),
    meta: { ...pageMeta(pg, total), statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) },
  };
}

async function getRaw(id) {
  const b = await prisma.booking.findUnique({ where: { id }, include: DETAIL_INCLUDE });
  if (!b) throw ApiError.notFound('Reservation not found');
  return b;
}

async function get(id) {
  return s.booking(await getRaw(id), { admin: true });
}

async function updateNotes(id, adminNotes, req) {
  const b = await prisma.booking.findUnique({ where: { id }, select: { id: true, referenceNo: true } });
  if (!b) throw ApiError.notFound('Reservation not found');
  await prisma.booking.update({ where: { id }, data: { adminNotes: adminNotes || null } });
  await activity.log(req, 'BOOKING_NOTES_UPDATED', 'Booking', id, { referenceNo: b.referenceNo });
  return get(id);
}

async function updateMeetingPlace(id, meetingPlace, req) {
  const b = await prisma.booking.findUnique({ where: { id }, select: { id: true, referenceNo: true } });
  if (!b) throw ApiError.notFound('Reservation not found');
  await prisma.booking.update({ where: { id }, data: { meetingPlace: meetingPlace || null } });
  await activity.log(req, 'BOOKING_MEETING_PLACE_UPDATED', 'Booking', id, { referenceNo: b.referenceNo });
  return get(id);
}

/** Printable reservation slip (PDF). */
async function printSlip(id, res) {
  const b = await getRaw(id);
  const company = (await prisma.websiteSetting.findUnique({ where: { key: 'company' } }))?.value ?? { name: 'Your Travel Agency' };
  const doc = pdf.startPdf(res, `reservation-${b.referenceNo}.pdf`);
  pdf.header(doc, company.name, `Reservation ${b.referenceNo}`, [company.email, company.phone, company.address].filter(Boolean).join(' · '));
  pdf.keyValues(doc, [
    ['Status', b.status],
    ['Payment status', b.paymentStatus.replace('_', ' ')],
    ['Tour', b.tourPackage.title],
    ['Destination', b.tourPackage.destination?.name],
    ['Travel date', `${ymdOf(b.travelDate)}${b.schedule.departureTime ? ` at ${b.schedule.departureTime}` : ''}`],
    ['Meeting point', b.tourPackage.meetingPoint],
    ['Customer meeting place', b.meetingPlace || 'Not given yet'],
    ['Travelers', b.numTravelers],
    ['Price per person', pdf.php(b.unitPrice)],
    ['Total amount', pdf.php(b.totalAmount)],
    ['Amount paid', pdf.php(b.amountPaid)],
    ['Balance', pdf.php(Math.max(0, Number(b.totalAmount) - Number(b.amountPaid)))],
    ['Booked by', b.contactName],
    ['Email / phone', `${b.contactEmail} / ${b.contactPhone}`],
    ['Booked on', b.createdAt.toLocaleString('en-PH', { timeZone: 'Asia/Manila' })],
    ['Special requests', b.specialRequests || '—'],
  ]);
  const partial = b.guests.length < b.numTravelers;
  doc.moveDown(0.6).font('Helvetica-Bold').fontSize(11).fillColor('#0e3d5c').text(partial ? `Lead traveler (${b.numTravelers} traveler(s) in total)` : 'Travelers');
  doc.moveDown(0.3);
  pdf.table(
    doc,
    [{ key: 'n', label: '#', width: 0.3 }, { key: 'name', label: 'Full name', width: 2.5 }, { key: 'type', label: 'Type', width: 0.8 }, { key: 'birth', label: 'Birth date', width: 1 }, { key: 'nat', label: 'Nationality', width: 1.2 }],
    b.guests.map((g, i) => ({ n: i + 1, name: `${g.fullName}${g.isLead ? ' (lead)' : ''}`, type: g.guestType, birth: ymdOf(g.birthDate) ?? '', nat: g.nationality ?? '' }))
  );
  const payments = b.payments.filter((p) => !p.voidedAt);
  if (payments.length) {
    doc.moveDown(0.8).font('Helvetica-Bold').fontSize(11).fillColor('#0e3d5c').text('Payments');
    doc.moveDown(0.3);
    pdf.table(
      doc,
      [{ key: 'date', label: 'Date', width: 1 }, { key: 'type', label: 'Type', width: 0.8 }, { key: 'method', label: 'Method', width: 1 }, { key: 'ref', label: 'Reference', width: 1.4 }, { key: 'amount', label: 'Amount', width: 1, align: 'right' }],
      payments.map((p) => ({ date: ymdOf(p.paymentDate), type: p.type, method: p.method.replace('_', ' '), ref: p.transactionReference ?? '', amount: pdf.php(p.amount) }))
    );
  }
  pdf.footer(doc);
  doc.end();
}

module.exports = { list, get, getRaw, updateNotes, updateMeetingPlace, printSlip, buildWhere };
