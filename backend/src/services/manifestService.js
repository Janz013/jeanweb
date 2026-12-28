/** Departure manifest: the list a guide or driver takes on the day (PDF). */
const { AGENCY_NAME } = require('../config/brand');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { ymdOf } = require('../utils/dates');
const pdf = require('../utils/pdf');

const to12h = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

async function data(scheduleId) {
  const schedule = await prisma.tourSchedule.findUnique({ where: { id: scheduleId }, include: { tourPackage: true } });
  if (!schedule) throw ApiError.notFound('Schedule not found');
  const bookings = await prisma.booking.findMany({
    where: { scheduleId, status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED'] } },
    include: { guests: { where: { isLead: true }, take: 1 } },
    // Earliest pick-up first, so the list follows the driver's route.
    orderBy: [{ pickupTime: 'asc' }, { createdAt: 'asc' }],
  });
  return { schedule, bookings };
}

const STATUS = { PENDING: ['Pending', '#92400e'], CONFIRMED: ['Confirmed', '#065f46'], COMPLETED: ['Completed', '#334155'] };
const longDate = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** The manifest PDF: letterhead, the day's figures, then one row per reservation with a tick box for roll call. */
async function print(scheduleId, res) {
  const { schedule, bookings } = await data(scheduleId);
  const company = (await prisma.websiteSetting.findUnique({ where: { key: 'company' } }))?.value ?? {};
  if (!company.name) company.name = AGENCY_NAME;
  const date = ymdOf(schedule.departureDate);
  const tour = schedule.tourPackage;
  const doc = pdf.startPdf(res, `manifest-${date}-${tour.slug}.pdf`, { landscape: true });
  const ours = bookings.reduce((n, b) => n + b.numTravelers - (b.transferredTravelers ?? 0), 0);
  const balance = (b) => Math.max(0, Number(b.totalAmount) - Number(b.amountPaid));
  const toCollect = bookings.reduce((n, b) => n + balance(b), 0);
  const pending = bookings.filter((b) => b.status === 'PENDING').length;

  pdf.letterhead(doc, company);
  pdf.titleBlock(doc, {
    eyebrow: 'Passenger manifest',
    title: tour.title,
    subtitle: [longDate(date), schedule.departureTime && `departs ${to12h(schedule.departureTime)}`, tour.meetingPoint && `meeting point: ${tour.meetingPoint}`].filter(Boolean).join('  ·  '),
  });
  pdf.stats(doc, [
    { label: 'Reservations', value: bookings.length },
    { label: 'Travelers', value: ours },
    { label: 'Awaiting confirmation', value: pending, color: pending ? '#92400e' : undefined },
    { label: 'To collect on the day', value: pdf.php(toCollect), color: toCollect ? '#9f1239' : '#065f46' },
  ]);

  if (!bookings.length) pdf.emptyNote(doc, 'No reservations for this departure.');
  else
    pdf.table(
      doc,
      [
        { key: 'n', label: '#', width: 0.3 },
        { key: 'here', label: 'Here', width: 0.45, type: 'check', align: 'center' },
        { key: 'time', label: 'Pick-up', width: 0.75 },
        { key: 'place', label: 'Pick-up location', width: 1.9 },
        { key: 'name', label: 'Lead traveler', width: 1.6 },
        { key: 'phone', label: 'Phone', width: 1 },
        { key: 'pax', label: 'Pax', width: 0.4, align: 'right' },
        { key: 'type', label: 'Type', width: 0.7 },
        { key: 'ref', label: 'Reference', width: 1.6 },
        { key: 'status', label: 'Status', width: 0.85, color: (r) => r.statusColor },
        { key: 'balance', label: 'To collect', width: 1, align: 'right', color: (r) => (r.owes ? '#9f1239' : '#065f46') },
        { key: 'notes', label: 'Notes', width: 1.55 },
      ],
      bookings.map((b, i) => {
        const owes = balance(b);
        const notes = [b.partnerAgency && `Guest of ${b.partnerAgency}`, b.transferredTo && `${b.transferredTravelers ?? b.numTravelers} with ${b.transferredTo}`, b.specialRequests].filter(Boolean).join(' · ');
        const [status, statusColor] = STATUS[b.status] ?? [b.status, '#334155'];
        return {
          n: i + 1,
          time: to12h(b.pickupTime ?? schedule.departureTime) || '—',
          place: b.meetingPlace || tour.meetingPoint || '—',
          name: b.guests[0]?.fullName ?? b.contactName,
          phone: b.contactPhone || '—',
          pax: b.numTravelers,
          type: b.vehicleName ? `Private · ${b.vehicleName}` : b.tourType === 'PRIVATE' ? 'Private' : 'Joiners',
          ref: b.referenceNo,
          status,
          statusColor,
          owes,
          balance: b.partnerAgency ? 'Agency' : owes > 0 ? pdf.php(owes) : 'Paid',
          notes,
        };
      }),
      { fontSize: 9, fit: true }
    );
  pdf.footer(doc, `${company.name} · Manifest ${date}`);
  doc.end();
}

module.exports = { print, data };
