/**
 * Reports. Each report returns a generic table { title, subtitle, columns, rows, totals? }
 * so the same data feeds the on-screen view and the CSV / Excel / PDF exports.
 * Revenue is always based on manually recorded, non-voided payments (minus refunds).
 */
const ExcelJS = require('exceljs');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { D } = require('../utils/money');
const { dateOnly, ymdOf, localYmd } = require('../utils/dates');
const pdf = require('../utils/pdf');
const { fullName } = require('../utils/serializers');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const VALUE_STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED'];
const num = (v) => Number(v ?? 0);
const m2 = (v) => D(v ?? 0).toFixed(2);

/** Default range: 1 Jan this year → today (Manila). createdAt bounds use +08:00. */
function range(q) {
  const ymd = localYmd();
  const from = q.from ?? `${ymd.slice(0, 4)}-01-01`;
  const to = q.to ?? ymd;
  if (from > to) throw ApiError.unprocessable('"From" date must be before "to" date');
  return {
    from, to,
    fromDate: dateOnly(from), toDate: dateOnly(to),
    fromTs: new Date(`${from}T00:00:00+08:00`), toTs: new Date(`${to}T23:59:59.999+08:00`),
    label: `${from} to ${to}`,
  };
}

const sumRow = (rows, keys, labelKey, label = 'TOTAL') => {
  const t = { [labelKey]: label };
  for (const k of keys) t[k] = rows.reduce((acc, r) => acc + num(r[k]), 0);
  return t;
};

// ─────────────────────────────── Reports ───────────────────────────────

async function bookings(q) {
  const r = range(q);
  const rows = await prisma.booking.findMany({
    where: {
      createdAt: { gte: r.fromTs, lte: r.toTs },
      ...(q.status && { status: q.status }),
      ...(q.tourPackageId && { tourPackageId: q.tourPackageId }),
    },
    include: { tourPackage: { select: { title: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const data = rows.map((b) => ({
    reference: b.referenceNo,
    bookedOn: localYmd(b.createdAt),
    customer: b.contactName,
    email: b.contactEmail,
    type: b.customerId ? 'Registered' : 'Guest',
    tour: b.tourPackage.title,
    tourType: b.vehicleName ? `Private · ${b.vehicleName}` : b.tourType === 'PRIVATE' ? 'Private' : 'Joiners',
    travelDate: ymdOf(b.travelDate),
    travelers: b.numTravelers,
    total: m2(b.totalAmount),
    paid: m2(b.amountPaid),
    balance: m2(Math.max(0, num(b.totalAmount) - num(b.amountPaid))),
    status: b.status,
    paymentStatus: b.paymentStatus,
  }));
  return {
    title: 'Booking report',
    subtitle: `Reservations made ${r.label}${q.status ? ` · status ${q.status}` : ''}`,
    landscape: true,
    columns: [
      { key: 'reference', label: 'Reference', width: 1.3 },
      { key: 'bookedOn', label: 'Booked on', type: 'date' },
      { key: 'customer', label: 'Customer', width: 1.3 },
      { key: 'type', label: 'Type', width: 0.8 },
      { key: 'tour', label: 'Tour', width: 1.5 },
      { key: 'tourType', label: 'Tour type', width: 0.7 },
      { key: 'travelDate', label: 'Travel date', type: 'date' },
      { key: 'travelers', label: 'Pax', type: 'int', width: 0.5 },
      { key: 'total', label: 'Total', type: 'money' },
      { key: 'paid', label: 'Paid', type: 'money' },
      { key: 'balance', label: 'Balance', type: 'money' },
      { key: 'status', label: 'Status', width: 0.9 },
      { key: 'paymentStatus', label: 'Payment', width: 1 },
    ],
    rows: data,
    totals: data.length ? { ...sumRow(data, ['travelers', 'total', 'paid', 'balance'], 'reference'), total: m2(data.reduce((a, b) => a + num(b.total), 0)), paid: m2(data.reduce((a, b) => a + num(b.paid), 0)), balance: m2(data.reduce((a, b) => a + num(b.balance), 0)) } : null,
  };
}

const RES_COLUMNS = (first) => [
  first,
  { key: 'total', label: 'Reservations', type: 'int' },
  { key: 'pending', label: 'Pending', type: 'int' },
  { key: 'confirmed', label: 'Confirmed', type: 'int' },
  { key: 'completed', label: 'Completed', type: 'int' },
  { key: 'cancelled', label: 'Cancelled', type: 'int' },
  { key: 'rejected', label: 'Rejected', type: 'int' },
  { key: 'travelers', label: 'Travelers*', type: 'int' },
  { key: 'value', label: 'Booking value*', type: 'money' },
];

const RES_SELECT = `
  COUNT(*) AS total,
  SUM(status = 'PENDING') AS pending, SUM(status = 'CONFIRMED') AS confirmed, SUM(status = 'COMPLETED') AS completed,
  SUM(status = 'CANCELLED') AS cancelled, SUM(status = 'REJECTED') AS rejected,
  SUM(CASE WHEN status IN ('PENDING','CONFIRMED','COMPLETED') THEN num_travelers ELSE 0 END) AS travelers,
  SUM(CASE WHEN status IN ('PENDING','CONFIRMED','COMPLETED') THEN total_amount ELSE 0 END) AS value`;

const toResRow = (r) => ({
  total: num(r?.total), pending: num(r?.pending), confirmed: num(r?.confirmed), completed: num(r?.completed),
  cancelled: num(r?.cancelled), rejected: num(r?.rejected), travelers: num(r?.travelers), value: m2(r?.value),
});

async function monthlyReservations(q) {
  const year = q.year ?? Number(localYmd().slice(0, 4));
  const raw = await prisma.$queryRawUnsafe(
    `SELECT MONTH(DATE_ADD(created_at, INTERVAL 8 HOUR)) AS m, ${RES_SELECT}
       FROM bookings WHERE YEAR(DATE_ADD(created_at, INTERVAL 8 HOUR)) = ? GROUP BY m`,
    year
  );
  const by = new Map(raw.map((r) => [num(r.m), r]));
  const rows = MONTHS.map((label, i) => ({ month: `${label} ${year}`, ...toResRow(by.get(i + 1)) }));
  const totals = { ...sumRow(rows, ['total', 'pending', 'confirmed', 'completed', 'cancelled', 'rejected', 'travelers'], 'month'), value: m2(rows.reduce((a, r) => a + num(r.value), 0)) };
  return { title: `Monthly reservations ${year}`, subtitle: 'By booking date. *Travelers and value exclude cancelled and rejected reservations.', columns: RES_COLUMNS({ key: 'month', label: 'Month' }), rows, totals };
}

async function annualReservations() {
  const raw = await prisma.$queryRawUnsafe(
    `SELECT YEAR(DATE_ADD(created_at, INTERVAL 8 HOUR)) AS y, ${RES_SELECT} FROM bookings GROUP BY y ORDER BY y`
  );
  const rows = raw.map((r) => ({ year: String(num(r.y)), ...toResRow(r) }));
  const totals = rows.length ? { ...sumRow(rows, ['total', 'pending', 'confirmed', 'completed', 'cancelled', 'rejected', 'travelers'], 'year'), value: m2(rows.reduce((a, r) => a + num(r.value), 0)) } : null;
  return { title: 'Annual reservations', subtitle: 'By booking date. *Travelers and value exclude cancelled and rejected reservations.', columns: RES_COLUMNS({ key: 'year', label: 'Year' }), rows, totals };
}

async function popular(q, by) {
  const r = range(q);
  const groups = await prisma.booking.groupBy({
    by: ['tourPackageId'],
    where: { createdAt: { gte: r.fromTs, lte: r.toTs }, status: { in: VALUE_STATUSES } },
    _count: { _all: true },
    _sum: { numTravelers: true, totalAmount: true, amountPaid: true },
  });
  const pkgs = await prisma.tourPackage.findMany({ where: { id: { in: groups.map((g) => g.tourPackageId) } }, include: { destination: { select: { name: true } } } });
  const pkgMap = new Map(pkgs.map((p) => [p.id, p]));
  const acc = new Map();
  for (const g of groups) {
    const p = pkgMap.get(g.tourPackageId);
    const key = by === 'destination' ? p.destination.name : p.title;
    const row = acc.get(key) ?? { name: key, ...(by === 'package' && { destination: p.destination.name }), bookings: 0, travelers: 0, value: 0, paid: 0 };
    row.bookings += g._count._all;
    row.travelers += g._sum.numTravelers ?? 0;
    row.value += num(g._sum.totalAmount);
    row.paid += num(g._sum.amountPaid);
    acc.set(key, row);
  }
  const rows = [...acc.values()].sort((a, b) => b.bookings - a.bookings || b.travelers - a.travelers).map((x, i) => ({ rank: i + 1, ...x, value: m2(x.value), paid: m2(x.paid) }));
  return {
    title: by === 'destination' ? 'Popular destinations' : 'Popular tour packages',
    subtitle: `Reservations made ${r.label} (excluding cancelled and rejected)`,
    columns: [
      { key: 'rank', label: '#', type: 'int', width: 0.4 },
      { key: 'name', label: by === 'destination' ? 'Destination' : 'Tour package', width: 2 },
      ...(by === 'package' ? [{ key: 'destination', label: 'Destination', width: 1.2 }] : []),
      { key: 'bookings', label: 'Reservations', type: 'int' },
      { key: 'travelers', label: 'Travelers', type: 'int' },
      { key: 'value', label: 'Booking value', type: 'money' },
      { key: 'paid', label: 'Amount paid', type: 'money' },
    ],
    rows,
  };
}

/** Everyone who booked in the period, grouped by email (there are no customer accounts). */
async function customers(q) {
  const r = range(q);
  const where = { createdAt: { gte: r.fromTs, lte: r.toTs }, contactEmail: { not: null } };
  const groups = await prisma.booking.groupBy({
    by: ['contactEmail'],
    where,
    _count: { _all: true },
    _sum: { numTravelers: true, amountPaid: true },
    _min: { createdAt: true },
    _max: { createdAt: true },
  });
  const latest = await prisma.booking.findMany({
    where: { contactEmail: { in: groups.map((g) => g.contactEmail) } },
    select: { contactEmail: true, contactName: true, contactPhone: true },
    orderBy: { createdAt: 'desc' },
  });
  const info = new Map();
  for (const l of latest) if (!info.has(l.contactEmail)) info.set(l.contactEmail, l);

  const rows = groups
    .map((g) => ({
      name: info.get(g.contactEmail)?.contactName ?? '',
      email: g.contactEmail,
      phone: info.get(g.contactEmail)?.contactPhone ?? '',
      first: localYmd(g._min.createdAt),
      last: localYmd(g._max.createdAt),
      bookings: g._count._all,
      travelers: g._sum.numTravelers ?? 0,
      paid: m2(g._sum.amountPaid),
    }))
    .sort((a, b) => b.bookings - a.bookings || a.name.localeCompare(b.name));
  return {
    title: 'Customer report',
    subtitle: `People who reserved in ${r.label}, grouped by email`,
    landscape: true,
    columns: [
      { key: 'name', label: 'Name', width: 1.5 },
      { key: 'email', label: 'Email', width: 1.8 },
      { key: 'phone', label: 'Phone', width: 1.1 },
      { key: 'first', label: 'First booking', type: 'date' },
      { key: 'last', label: 'Latest booking', type: 'date' },
      { key: 'bookings', label: 'Reservations', type: 'int' },
      { key: 'travelers', label: 'Travelers', type: 'int' },
      { key: 'paid', label: 'Total paid', type: 'money' },
    ],
    rows,
  };
}

async function payments(q) {
  const r = range(q);
  const rows = await prisma.manualPayment.findMany({
    where: { paymentDate: { gte: r.fromDate, lte: r.toDate }, ...(!q.includeVoided && { voidedAt: null }), ...(q.method && { method: q.method }) },
    include: { booking: { select: { referenceNo: true, contactName: true } }, recordedBy: { select: { firstName: true, lastName: true } } },
    orderBy: [{ paymentDate: 'asc' }, { id: 'asc' }],
  });
  const data = rows.map((p) => ({
    date: ymdOf(p.paymentDate),
    reference: p.booking.referenceNo,
    customer: p.booking.contactName,
    type: p.type,
    method: p.method.replace('_', ' '),
    transactionRef: p.transactionReference ?? '',
    amount: m2(p.type === 'REFUND' ? -num(p.amount) : p.amount),
    recordedBy: fullName(p.recordedBy),
    recordedOn: localYmd(p.createdAt),
    note: p.voidedAt ? `VOIDED: ${p.voidReason}` : p.notes ?? '',
  }));
  const active = data.filter((d) => !d.note.startsWith('VOIDED'));
  return {
    title: 'Manual payment report',
    subtitle: `Payments recorded by staff, by payment date ${r.label}. Refunds are negative.`,
    landscape: true,
    columns: [
      { key: 'date', label: 'Payment date', type: 'date' },
      { key: 'reference', label: 'Booking ref.', width: 1.3 },
      { key: 'customer', label: 'Customer', width: 1.3 },
      { key: 'type', label: 'Type', width: 0.8 },
      { key: 'method', label: 'Method', width: 0.9 },
      { key: 'transactionRef', label: 'Transaction ref.', width: 1.2 },
      { key: 'amount', label: 'Amount', type: 'money' },
      { key: 'recordedBy', label: 'Recorded by', width: 1.1 },
      { key: 'recordedOn', label: 'Recorded on', type: 'date' },
      { key: 'note', label: 'Notes', width: 1.5 },
    ],
    rows: data,
    totals: data.length ? { date: 'NET TOTAL', amount: m2(active.reduce((a, d) => a + num(d.amount), 0)) } : null,
  };
}

async function revenue(q) {
  const r = range(q);
  const raw = await prisma.$queryRaw`
    SELECT DATE_FORMAT(payment_date, '%Y-%m') AS month,
           SUM(CASE WHEN type = 'PAYMENT' THEN amount ELSE 0 END) AS payments,
           SUM(CASE WHEN type = 'REFUND' THEN amount ELSE 0 END) AS refunds,
           SUM(type = 'PAYMENT') AS paymentCount,
           SUM(CASE WHEN type = 'PAYMENT' AND method = 'CASH' THEN amount ELSE 0 END) AS cash,
           SUM(CASE WHEN type = 'PAYMENT' AND method = 'GCASH' THEN amount ELSE 0 END) AS gcash,
           SUM(CASE WHEN type = 'PAYMENT' AND method = 'MAYA' THEN amount ELSE 0 END) AS maya,
           SUM(CASE WHEN type = 'PAYMENT' AND method = 'BANK_TRANSFER' THEN amount ELSE 0 END) AS bank,
           SUM(CASE WHEN type = 'PAYMENT' AND method = 'WISE' THEN amount ELSE 0 END) AS wise,
           SUM(CASE WHEN type = 'PAYMENT' AND method = 'OTHER' THEN amount ELSE 0 END) AS other
      FROM manual_payments
     WHERE voided_at IS NULL AND payment_date BETWEEN ${r.fromDate} AND ${r.toDate}
     GROUP BY month ORDER BY month`;
  const rows = raw.map((x) => ({
    month: x.month,
    paymentCount: num(x.paymentCount),
    cash: m2(x.cash), gcash: m2(x.gcash), maya: m2(x.maya), bank: m2(x.bank), wise: m2(x.wise), other: m2(x.other),
    payments: m2(x.payments), refunds: m2(x.refunds), net: m2(num(x.payments) - num(x.refunds)),
  }));
  const keys = ['cash', 'gcash', 'maya', 'bank', 'wise', 'other', 'payments', 'refunds', 'net'];
  const totals = rows.length ? { month: 'TOTAL', paymentCount: rows.reduce((a, x) => a + x.paymentCount, 0), ...Object.fromEntries(keys.map((k) => [k, m2(rows.reduce((a, x) => a + num(x[k]), 0))])) } : null;
  return {
    title: 'Revenue report',
    subtitle: `Based on manually recorded payments (not online), ${r.label}`,
    landscape: true,
    columns: [
      { key: 'month', label: 'Month' },
      { key: 'paymentCount', label: 'No. of payments', type: 'int' },
      { key: 'cash', label: 'Cash', type: 'money' },
      { key: 'gcash', label: 'GCash', type: 'money' },
      { key: 'maya', label: 'Maya', type: 'money' },
      { key: 'bank', label: 'Bank transfer', type: 'money' },
      { key: 'wise', label: 'Wise', type: 'money' },
      { key: 'other', label: 'Other', type: 'money' },
      { key: 'payments', label: 'Payments', type: 'money' },
      { key: 'refunds', label: 'Refunds', type: 'money' },
      { key: 'net', label: 'Net revenue', type: 'money' },
    ],
    rows,
    totals,
  };
}

const REPORTS = {
  bookings,
  'monthly-reservations': monthlyReservations,
  'annual-reservations': annualReservations,
  'popular-destinations': (q) => popular(q, 'destination'),
  'popular-packages': (q) => popular(q, 'package'),
  customers,
  payments,
  revenue,
};

async function run(type, q) {
  const fn = REPORTS[type];
  if (!fn) throw ApiError.notFound('Unknown report');
  return fn(q);
}

// ─────────────────────────────── Exporters ───────────────────────────────

const numeric = (c) => c?.type === 'money' || c?.type === 'int';

const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // block spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function toCsv(report) {
  const lines = [report.columns.map((c) => csvCell(c.label)).join(',')];
  for (const r of report.rows) lines.push(report.columns.map((c) => csvCell(r[c.key])).join(','));
  if (report.totals) lines.push(report.columns.map((c) => csvCell(report.totals[c.key] ?? '')).join(','));
  return `﻿${lines.join('\r\n')}\r\n`; // BOM so Excel opens UTF-8 (names with ñ) correctly
}

async function toXlsx(report, companyName) {
  const wb = new ExcelJS.Workbook();
  wb.creator = companyName;
  const ws = wb.addWorksheet(report.title.slice(0, 31));
  ws.addRow([companyName]).font = { bold: true, size: 14, color: { argb: 'FF0E3D5C' } };
  ws.addRow([report.title]).font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
  if (report.subtitle) ws.addRow([report.subtitle]).font = { color: { argb: 'FF64748B' } };
  ws.addRow([`Generated ${new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' })}`]).font = { size: 9, color: { argb: 'FF64748B' } };
  ws.addRow([]);
  const line = { style: 'thin', color: { argb: 'FFE2E8F0' } };
  const header = ws.addRow(report.columns.map((c) => c.label));
  header.height = 20;
  header.eachCell((cell, i) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E3D5C' } };
    cell.alignment = { vertical: 'middle', horizontal: numeric(report.columns[i - 1]) ? 'right' : 'left' };
  });
  const cellValue = (c, v) => (numeric(c) ? (v === '' || v == null ? null : Number(v)) : v);
  report.rows.forEach((r, idx) => {
    const row = ws.addRow(report.columns.map((c) => cellValue(c, r[c.key])));
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.border = { bottom: line };
      if (idx % 2) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    });
  });
  if (report.totals) {
    const row = ws.addRow(report.columns.map((c) => cellValue(c, report.totals[c.key] ?? null)));
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { bold: true, color: { argb: 'FF0E3D5C' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
      cell.border = { top: { style: 'thin', color: { argb: 'FF0E3D5C' } } };
    });
  }
  report.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.max(10, Math.round((c.width ?? 1) * 14));
    if (c.type === 'money') col.numFmt = '#,##0.00';
    if (c.type === 'int') col.numFmt = '#,##0';
  });
  if (report.rows.length) ws.autoFilter = { from: { row: header.number, column: 1 }, to: { row: header.number, column: report.columns.length } };
  ws.views = [{ state: 'frozen', ySplit: header.number }];
  ws.pageSetup = { orientation: report.landscape || report.columns.length > 7 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
  return wb.xlsx.writeBuffer();
}

/**
 * Headline figures for the top of a PDF report: the last three totalled money or count columns
 * (e.g. Total / Paid / Balance, or Payments / Refunds / Net revenue). Reports without totals get none.
 */
function headlineFigures(report) {
  if (!report.totals) return [];
  const fmt = (c, v) => (c.type === 'money' ? pdf.php(v) : Number(v).toLocaleString('en-PH'));
  return report.columns
    .filter((c) => (c.type === 'money' || ['total', 'travelers'].includes(c.key)) && report.totals[c.key] !== undefined && report.totals[c.key] !== '' && report.totals[c.key] !== null)
    .slice(-3)
    .map((c) => ({ label: c.label.replace(/\*$/, ''), value: fmt(c, report.totals[c.key]), color: c.key === 'balance' && Number(report.totals[c.key]) > 0 ? '#9f1239' : undefined }));
}

// Columns holding codes such as PARTIALLY_PAID, shown as words in the PDF (the spreadsheet keeps the codes for filtering).
const WORD_COLUMNS = ['status', 'paymentStatus', 'type', 'method'];

function toPdf(report, company, res, filename) {
  const doc = pdf.startPdf(res, filename, { landscape: report.landscape || report.columns.length > 7 });
  pdf.letterhead(doc, company);
  pdf.titleBlock(doc, { eyebrow: 'Report', title: report.title, subtitle: report.subtitle });
  pdf.stats(doc, headlineFigures(report));
  const fmt = (c, v) => (c.type === 'money' && v !== '' && v != null ? pdf.php(v) : WORD_COLUMNS.includes(c.key) ? pdf.humanize(v) : v);
  const rows = report.rows.map((r) => Object.fromEntries(report.columns.map((c) => [c.key, fmt(c, r[c.key])])));
  if (report.totals) rows.push(Object.fromEntries(report.columns.map((c) => [c.key, fmt(c, report.totals[c.key] ?? '')])));
  if (!report.rows.length) pdf.emptyNote(doc, 'No data for the selected period.');
  else pdf.table(doc, report.columns.map((c) => ({ ...c, align: numeric(c) ? 'right' : 'left' })), rows, { total: Boolean(report.totals), fit: true, fontSize: report.columns.length > 10 ? 8 : 8.5 });
  pdf.footer(doc, `${company.name} · ${report.title}`);
  doc.end();
}

module.exports = { run, toCsv, toXlsx, toPdf, REPORTS, csvCell };
