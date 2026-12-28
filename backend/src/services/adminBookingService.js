/** Reservation management for staff: search/filter, details, notes, printable slip. */
const { AGENCY_NAME } = require('../config/brand');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { dateOnly, ymdOf } = require('../utils/dates');
const { depositOf, depositDue } = require('../utils/deposit');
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
  reviews: { select: { id: true } },
  trip: { select: { id: true, referenceNo: true, _count: { select: { bookings: true } } } },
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
      include: { tourPackage: { select: { id: true, title: true, slug: true, coverImageUrl: true } }, schedule: true, trip: { select: { id: true, referenceNo: true, _count: { select: { bookings: true } } } } },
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

const SLIP_STATUS = {
  PENDING: ['Pending review', '#fef3c7', '#92400e'],
  CONFIRMED: ['Confirmed', '#d1fae5', '#065f46'],
  REJECTED: ['Rejected', '#ffe4e6', '#9f1239'],
  CANCELLED: ['Cancelled', '#ffe4e6', '#9f1239'],
  COMPLETED: ['Completed', '#e2e8f0', '#334155'],
};
const SLIP_PAYMENT = {
  UNPAID: ['Unpaid', '#ffe4e6', '#9f1239'],
  PARTIALLY_PAID: ['Partly paid', '#fef3c7', '#92400e'],
  PAID: ['Paid in full', '#d1fae5', '#065f46'],
  REFUNDED: ['Refunded', '#e2e8f0', '#334155'],
  PARTNER: ['Partner agency guest', '#e2e8f0', '#334155'],
};
const titleCase = (v) => String(v ?? '').toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
/** "07:30" → "7:30 AM". */
const time12 = (hhmm) => {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const longDate = (d) => new Date(`${ymdOf(d)}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const shortDate = (d) => (d ? new Date(`${ymdOf(d)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '');

async function companyInfo() {
  const company = (await prisma.websiteSetting.findUnique({ where: { key: 'company' } }))?.value ?? {};
  if (!company.name) company.name = AGENCY_NAME;
  return company;
}

/** "RESERVATION SLIP", the reference in large type, status and payment pills, and when it was booked. */
function slipHeading(doc, { referenceNo, status, paymentStatus, createdAt, eyebrow = 'RESERVATION SLIP' }) {
  const x = doc.page.margins.left;
  const width = doc.page.width - x - doc.page.margins.right;
  const top = doc.y;
  doc.font('Helvetica-Bold').fontSize(8).fillColor(pdf.MUTED).text(eyebrow, x, top, { characterSpacing: 1 });
  doc.font('Helvetica-Bold').fontSize(20).fillColor(pdf.PLUM).text(referenceNo, x, top + 12);
  const [sLabel, sFill, sColor] = SLIP_STATUS[status] ?? [titleCase(status), '#e2e8f0', '#334155'];
  const [pLabel, pFill, pColor] = SLIP_PAYMENT[paymentStatus] ?? [titleCase(paymentStatus), '#e2e8f0', '#334155'];
  doc.font('Helvetica-Bold').fontSize(8);
  const pW = doc.widthOfString(pLabel) + 14;
  const sW = doc.widthOfString(sLabel) + 14;
  const right = x + width;
  pdf.pill(doc, pLabel, right - pW, top + 16, { fill: pFill, color: pColor });
  pdf.pill(doc, sLabel, right - pW - 6 - sW, top + 16, { fill: sFill, color: sColor });
  doc.font('Helvetica').fontSize(8).fillColor(pdf.MUTED).text(`Booked ${createdAt.toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' })}`, right - 200, top + 2, { width: 200, align: 'right' });
  doc.y = top + 44;
}

/** Reminder for the traveler and the staff signature, side by side, kept together on one page. */
function slipClosing(doc, note, colW, gap) {
  const x = doc.page.margins.left;
  doc.font('Helvetica').fontSize(8.5);
  const boxH = Math.max(86, doc.heightOfString(note, { width: colW - 24 }) + 18);
  if (doc.y + 18 + boxH > doc.page.height - doc.page.margins.bottom) doc.addPage();
  const ny = doc.y + 18;
  doc.roundedRect(x, ny, colW, boxH, 6).fill('#fff5f9');
  doc.rect(x, ny, 3, boxH).fill(pdf.PINK);
  doc.font('Helvetica').fontSize(8.5).fillColor('#851343').text(note, x + 14, ny + 10, { width: colW - 24 });
  pdf.signatureBox(doc, x + colW + gap, ny, colW, boxH, { title: 'Verified by' });
}

const method = (m) => (m === 'GCASH' ? 'GCash' : titleCase(m));
const paymentRow = (p) => {
  const refund = p.type === 'REFUND';
  return [
    '',
    `${shortDate(p.paymentDate)} · ${refund ? 'Refund, ' : ''}${method(p.method)}`,
    { wide: true, sub: p.transactionReference ? `Ref. ${p.transactionReference}` : undefined, right: `${refund ? '- ' : ''}${pdf.php(p.amount)}`, rightColor: refund ? '#9f1239' : undefined },
  ];
};

/** Printable reservation slip (PDF): letterhead with the logo, status, tour and payment cards, travelers, payments. */
async function printSlip(id, res) {
  const b = await getRaw(id);
  const company = await companyInfo();
  const doc = pdf.startPdf(res, `reservation-${b.referenceNo}.pdf`);
  const x = doc.page.margins.left;
  const width = doc.page.width - x - doc.page.margins.right;

  pdf.letterhead(doc, company);
  slipHeading(doc, b.partnerAgency ? { ...b, paymentStatus: 'PARTNER' } : b);

  // Tour on the left; payment (with the payments received) and contact stacked on the right, both columns ending level.
  const gap = 12;
  const colW = (width - gap) / 2;
  const balance = Math.max(0, Number(b.totalAmount) - Number(b.amountPaid));
  const departs = time12(b.schedule?.departureTime);
  const payments = b.payments.filter((p) => !p.voidedAt);
  const tourRows = [
    ...(b.tourPackage.kind === 'VAN'
      ? [
          ['Van transfer', b.tourPackage.title, { bold: true }],
          ['Van type', b.vehicleName ? `Private · ${b.vehicleName}` : b.tourType === 'PRIVATE' ? 'Private van (the whole van)' : 'Shared van'],
          ['Route', `${b.tourPackage.routeFrom ? `${b.tourPackage.routeFrom} → ` : ''}${b.tourPackage.destination?.name ?? ''}`],
        ]
      : [
          ['Tour', b.tourPackage.title, { bold: true }],
          ['Tour type', b.vehicleName ? `Private · ${b.vehicleName}` : b.tourType === 'PRIVATE' ? 'Private (just this group)' : 'Joiners (shared tour)'],
          ['Destination', b.tourPackage.destination?.name],
        ]),
    ['Travel date', longDate(b.travelDate), { bold: true }],
    ['Pick-up time', b.pickupTime ? time12(b.pickupTime) : departs ? `Tour departs ${departs}` : 'To be confirmed'],
    ['Meeting point', b.tourPackage.meetingPoint || '—'],
    ['Pick-up location', b.meetingPlace || 'Not given yet'],
    ['Special requests', b.specialRequests || 'None'],
  ];
  const paymentRows = b.partnerAgency
    ? [['Booked through', b.partnerAgency, { bold: true }], [b.tourPackage.kind === 'VAN' ? 'Passengers' : 'Travelers', String(b.numTravelers)], ['Payment', 'Settled with the agency']]
    : [
    // A private van is one price for the whole van.
    b.perVehicle ? ['Passengers', `${b.numTravelers} · ${pdf.php(b.unitPrice)} for the ${b.vehicleName ? 'vehicle' : 'van'}`] : ['Travelers', `${b.numTravelers} × ${pdf.php(b.unitPrice)}`],
    ['Total amount', pdf.php(b.totalAmount), { bold: true }],
    ['50% deposit', pdf.php(depositOf(b.totalAmount))],
    ['Amount paid', pdf.php(b.amountPaid)],
    ['Balance due', `${pdf.php(balance)}${balance > 0 && Number(depositDue(b)) <= 0 ? ' (in person)' : ''}`, { bold: true, color: balance > 0 ? '#9f1239' : '#065f46' }],
    ...(payments.length ? [{ divider: 'Payments received' }] : []),
    ...payments.map(paymentRow),
  ];
  const contactRows = [
    ['Booked by', b.contactName, { bold: true }],
    ['Email', b.contactEmail || '—'],
    ['Phone', b.contactPhone || '—'],
  ];
  const cardsTop = doc.y;
  const rightH = pdf.cardHeight(doc, paymentRows, colW) + gap + pdf.cardHeight(doc, contactRows, colW);
  const leftH = pdf.cardHeight(doc, tourRows, colW);
  const leftBottom = pdf.card(doc, 'Tour', tourRows, x, cardsTop, colW, { minHeight: rightH });
  const payBottom = pdf.card(doc, 'Payment', paymentRows, x + colW + gap, cardsTop, colW);
  const contactMin = leftH - (payBottom - cardsTop) - gap;
  const rightBottom = pdf.card(doc, 'Contact', contactRows, x + colW + gap, payBottom + gap, colW, { minHeight: contactMin });
  doc.y = Math.max(leftBottom, rightBottom) + 18;

  // Travelers
  const partial = b.guests.length < b.numTravelers;
  pdf.sectionTitle(doc, partial ? `Lead traveler (${b.numTravelers} in total)` : `Travelers (${b.numTravelers})`);
  pdf.table(
    doc,
    [{ key: 'n', label: '#', width: 0.3 }, { key: 'name', label: 'Full name', width: 2.6 }, { key: 'type', label: 'Type', width: 0.8 }, { key: 'birth', label: 'Birth date', width: 1.1 }, { key: 'nat', label: 'Nationality', width: 1.2 }],
    b.guests.map((g, i) => ({ n: i + 1, name: `${g.fullName}${g.isLead ? '  (lead)' : ''}`, type: titleCase(g.guestType), birth: shortDate(g.birthDate), nat: g.nationality ?? '' })),
    { fontSize: 9 }
  );

  slipClosing(doc, `Please bring this slip (printed or on your phone) and a valid ID on the day of the tour. Quote ${b.referenceNo} when you pay or contact us.`, colW, gap);

  pdf.footer(doc, `${company.name} · ${b.referenceNo}`);
  doc.end();
}

/**
 * Slip for a whole cart reservation: one reference, payment and contact cards, every tour as a line,
 * and one signature. `t` is a trip with its bookings (tour, schedule, payments) and the summary
 * figures from adminTripService.
 */
async function printTripSlip(t, summary, res) {
  const company = await companyInfo();
  const doc = pdf.startPdf(res, `reservation-${t.referenceNo}.pdf`);
  const x = doc.page.margins.left;
  const width = doc.page.width - x - doc.page.margins.right;
  pdf.letterhead(doc, company);
  slipHeading(doc, { referenceNo: t.referenceNo, status: summary.status, paymentStatus: summary.paymentStatus, createdAt: t.createdAt });

  const gap = 12;
  const colW = (width - gap) / 2;
  const balance = Number(summary.balance);
  // A payment split over the tours is one row here (same entry, date, method and reference).
  const groups = new Map();
  for (const p of t.bookings.flatMap((b) => b.payments).filter((p) => !p.voidedAt)) {
    const key = [p.type, ymdOf(p.paymentDate), p.method, p.transactionReference ?? '', p.createdAt.toISOString().slice(0, 19)].join('|');
    const g = groups.get(key);
    if (g) g.amount = Number(g.amount) + Number(p.amount);
    else groups.set(key, { ...p, amount: Number(p.amount) });
  }
  const payments = [...groups.values()].sort((a, b) => a.paymentDate - b.paymentDate);
  const paymentRows = [
    ['Tours', String(t.bookings.length)],
    ['Total amount', pdf.php(summary.totalAmount), { bold: true }],
    ['50% deposit', pdf.php(summary.depositAmount)],
    ['Amount paid', pdf.php(summary.amountPaid)],
    ['Balance due', pdf.php(balance), { bold: true, color: balance > 0 ? '#9f1239' : '#065f46' }],
    ...(payments.length ? [{ divider: 'Payments received' }] : []),
    ...payments.map(paymentRow),
  ];
  const requests = t.bookings.find((b) => b.specialRequests)?.specialRequests;
  const contactRows = [
    ['Booked by', t.contactName, { bold: true }],
    ['Email', t.contactEmail],
    ['Phone', t.contactPhone],
    ['Special requests', requests || 'None'],
  ];
  const cardsTop = doc.y;
  const payH = pdf.cardHeight(doc, paymentRows, colW);
  const contactH = pdf.cardHeight(doc, contactRows, colW);
  const tallest = Math.max(payH, contactH);
  const payBottom = pdf.card(doc, 'Payment', paymentRows, x, cardsTop, colW, { minHeight: tallest });
  const contactBottom = pdf.card(doc, 'Contact', contactRows, x + colW + gap, cardsTop, colW, { minHeight: tallest });
  doc.y = Math.max(payBottom, contactBottom) + 18;

  pdf.sectionTitle(doc, `Tours (${t.bookings.length})`);
  const lines = t.bookings.map((b) => {
    const departs = time12(b.schedule?.departureTime);
    return {
      ref: b.referenceNo.slice(t.referenceNo.length) || b.referenceNo,
      tour: b.tourPackage.title,
      date: shortDate(b.travelDate),
      pickup: [b.pickupTime ? time12(b.pickupTime) : departs ? `From ${departs}` : '', b.meetingPlace].filter(Boolean).join('\n') || 'To be confirmed',
      type: b.vehicleName ? `Private · ${b.vehicleName}` : b.tourType === 'PRIVATE' ? 'Private' : 'Joiners',
      pax: String(b.numTravelers),
      status: SLIP_STATUS[b.status]?.[0] ?? titleCase(b.status),
      amount: pdf.php(b.totalAmount),
      _cancelled: ['REJECTED', 'CANCELLED'].includes(b.status),
    };
  });
  pdf.table(
    doc,
    [
      { key: 'ref', label: 'Line', width: 0.45 },
      { key: 'tour', label: 'Tour', width: 2.2 },
      { key: 'date', label: 'Date', width: 0.95 },
      { key: 'pickup', label: 'Pick-up', width: 1.5 },
      { key: 'type', label: 'Type', width: 0.7 },
      { key: 'pax', label: 'Pax', width: 0.4, align: 'right' },
      { key: 'status', label: 'Status', width: 0.95, color: (r) => (r._cancelled ? '#9f1239' : undefined) },
      { key: 'amount', label: 'Amount', width: 1, align: 'right' },
    ],
    [...lines, { ref: '', tour: lines.some((l) => l._cancelled) ? 'Total (without cancelled tours)' : 'Total', date: '', pickup: '', type: '', pax: String(summary.travelers), status: '', amount: pdf.php(summary.totalAmount) }],
    { fontSize: 8.5, total: true }
  );

  slipClosing(doc, `Please bring this slip (printed or on your phone) and a valid ID on the day of each tour. Quote ${t.referenceNo} when you pay or contact us.`, colW, gap);
  pdf.footer(doc, `${company.name} · ${t.referenceNo}`);
  doc.end();
}

module.exports = { list, get, getRaw, updateNotes, updateMeetingPlace, printSlip, printTripSlip, buildWhere, DETAIL_INCLUDE };
