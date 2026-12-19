/** Departure manifest: the list a guide or driver takes on the day (PDF). */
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

async function print(scheduleId, res) {
  const { schedule, bookings } = await data(scheduleId);
  const company = (await prisma.websiteSetting.findUnique({ where: { key: 'company' } }))?.value ?? { name: 'Your Travel Agency' };
  const date = ymdOf(schedule.departureDate);
  const doc = pdf.startPdf(res, `manifest-${date}-${schedule.tourPackage.slug}.pdf`, { landscape: true });
  const ours = bookings.reduce((n, b) => n + b.numTravelers - (b.transferredTravelers ?? 0), 0);
  const transferred = bookings.reduce((n, b) => n + (b.transferredTravelers ?? 0), 0);
  pdf.header(doc, company.name, `Manifest: ${schedule.tourPackage.title}`, `${date}${schedule.departureTime ? ` · departs ${to12h(schedule.departureTime)}` : ''} · ${ours} traveler(s) with us${transferred ? ` · ${transferred} with partner agencies` : ''}`);
  pdf.table(
    doc,
    [
      { key: 'n', label: '#', width: 0.3 },
      { key: 'time', label: 'Pick-up', width: 0.7 },
      { key: 'place', label: 'Meeting place', width: 2.2 },
      { key: 'name', label: 'Lead traveler', width: 1.6 },
      { key: 'phone', label: 'Phone', width: 1.1 },
      { key: 'pax', label: 'Pax', width: 0.4, align: 'right' },
      { key: 'ref', label: 'Reference', width: 1.3 },
      { key: 'status', label: 'Status', width: 0.9 },
      { key: 'balance', label: 'To collect', width: 0.9, align: 'right' },
      { key: 'notes', label: 'Notes', width: 1.8 },
    ],
    bookings.map((b, i) => {
      const balance = Math.max(0, Number(b.totalAmount) - Number(b.amountPaid));
      const notes = [b.transferredTo && `${b.transferredTravelers ?? b.numTravelers} with ${b.transferredTo}`, b.specialRequests].filter(Boolean).join(' · ');
      return {
        n: i + 1,
        time: to12h(b.pickupTime ?? schedule.departureTime),
        place: b.meetingPlace || schedule.tourPackage.meetingPoint || '—',
        name: b.guests[0]?.fullName ?? b.contactName,
        phone: b.contactPhone,
        pax: b.numTravelers,
        ref: b.referenceNo,
        status: b.status === 'PENDING' ? 'Pending' : b.status === 'CONFIRMED' ? 'Confirmed' : 'Completed',
        balance: balance > 0 ? pdf.php(balance) : 'Paid',
        notes,
      };
    })
  );
  if (!bookings.length) doc.moveDown().font('Helvetica').fontSize(10).fillColor('#64748b').text('No reservations for this departure.');
  pdf.footer(doc);
  doc.end();
}

module.exports = { print, data };
