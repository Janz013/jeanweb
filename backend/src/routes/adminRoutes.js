/**
 * /api/admin/*: every route requires a logged-in ADMIN or STAFF user (checked on the server).
 * ADMIN-only areas: payment voids, staff, settings, reports, activity log, deleting past reservations.
 * Handlers are thin: validation in validators/admin.js, logic in services.
 */
const { AGENCY_NAME } = require('../config/brand');
const { Router } = require('express');
const v = require('../validators/admin');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { staffOnly, adminOnly } = require('../middleware/authorize');
const { upload, verifyImageSignature } = require('../middleware/upload');
const prisma = require('../config/prisma');
const { ok, created } = require('../utils/respond');
const { paginate, pageMeta } = require('../utils/pagination');
const { localYmd } = require('../utils/dates');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');

const catalogue = require('../services/adminCatalogueService');
const schedules = require('../services/scheduleService');
const daily = require('../services/dailyDepartureService');
const bookings = require('../services/bookingService');
const adminBookings = require('../services/adminBookingService');
const payments = require('../services/paymentService');
const adminTrips = require('../services/adminTripService');
const users = require('../services/userAdminService');
const inquiries = require('../services/inquiryService');
const reviews = require('../services/reviewService');
const reviewLink = require('../services/reviewLinkService');
const settings = require('../services/settingsService');
const stats = require('../services/statsService');
const reports = require('../services/reportService');
const followups = require('../services/bookingFollowupService');
const manifest = require('../services/manifestService');
const privacy = require('../services/privacyService');
const partnerGuests = require('../services/partnerGuestService');
const storage = require('../services/storageService');
const pastBookings = require('../services/pastBookingService');

const r = Router();
r.use(authenticate, staffOnly);

const one = upload.single('image');
const many = upload.array('images', 10);

// ── Overview ──
r.get('/stats', async (_req, res) => ok(res, await stats.overview()));

// ── Destinations ──
r.get('/destinations', validate(v.listQuery), async (req, res) => {
  const { items, meta } = await catalogue.listDestinations(req.data);
  ok(res, items, { meta });
});
r.post('/destinations', validate(v.destinationCreate), async (req, res) => created(res, await catalogue.createDestination(req.data, req)));
r.get('/destinations/:id', validate(v.id), async (req, res) => ok(res, await catalogue.getDestination(req.data.id)));
r.patch('/destinations/:id', validate(v.destinationUpdate), async (req, res) => ok(res, await catalogue.updateDestination(req.data.id, req.data, req)));
r.delete('/destinations/:id', validate(v.id), async (req, res) => {
  await catalogue.deleteDestination(req.data.id, req);
  ok(res, null, { message: 'Destination deleted' });
});
r.post('/destinations/:id/cover', one, verifyImageSignature, validate(v.id), async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Please choose an image');
  ok(res, await catalogue.setDestinationCover(req.data.id, req.file, req));
});
r.post('/destinations/:id/images', many, verifyImageSignature, validate(v.imagesAdd), async (req, res) => created(res, await catalogue.addImages('destination', req.data.id, req.files, req.data, req)));

// ── Categories ──
r.get('/categories', async (_req, res) => ok(res, await catalogue.listCategories()));
r.post('/categories', validate(v.categoryCreate), async (req, res) => created(res, await catalogue.createCategory(req.data, req)));
r.patch('/categories/:id', validate(v.categoryUpdate), async (req, res) => ok(res, await catalogue.updateCategory(req.data.id, req.data, req)));
r.delete('/categories/:id', validate(v.id), async (req, res) => {
  await catalogue.deleteCategory(req.data.id, req);
  ok(res, null, { message: 'Category deleted' });
});

// ── Tour packages ──
r.get('/tours', validate(v.tourList), async (req, res) => {
  const { items, meta } = await catalogue.listTours(req.data);
  ok(res, items, { meta });
});
r.post('/tours', validate(v.tourCreate), async (req, res) => created(res, await catalogue.createTour(req.data, req)));
r.get('/tours/:id', validate(v.id), async (req, res) => ok(res, await catalogue.getTour(req.data.id)));
r.patch('/tours/:id', validate(v.tourUpdate), async (req, res) => ok(res, await catalogue.updateTour(req.data.id, req.data, req)));
r.delete('/tours/:id', validate(v.id), async (req, res) => {
  await catalogue.deleteTour(req.data.id, req);
  ok(res, null, { message: 'Tour package deleted' });
});
r.post('/tours/:id/cover', one, verifyImageSignature, validate(v.id), async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Please choose an image');
  ok(res, await catalogue.setTourCover(req.data.id, req.file, req));
});
r.post('/tours/:id/images', many, verifyImageSignature, validate(v.imagesAdd), async (req, res) => created(res, await catalogue.addImages('tour', req.data.id, req.files, req.data, req)));

// ── Gallery (images of destinations + tours) ──
r.get('/gallery', validate(v.galleryList), async (req, res) => ok(res, await catalogue.listGallery(req.data)));
r.patch('/images/:type/:id', validate(v.imageUpdate), async (req, res) => ok(res, await catalogue.updateImage(req.data.type, req.data.id, req.data, req)));
r.delete('/images/:type/:id', validate(v.imageDelete), async (req, res) => {
  await catalogue.deleteImage(req.data.type, req.data.id, req);
  ok(res, null, { message: 'Image deleted' });
});

// ── Schedules ──
// Daily tours: month calendar and switching dates on/off (before /schedules/:id).
r.get('/schedules/calendar', validate(v.scheduleCalendar), async (req, res) => ok(res, await daily.month(req.data)));
r.post('/schedules/availability', validate(v.scheduleAvailability), async (req, res) => ok(res, await daily.setAvailability(req.data, req)));
r.get('/schedules', validate(v.scheduleList), async (req, res) => {
  const { items, meta } = await schedules.list(req.data);
  ok(res, items, { meta });
});
r.post('/schedules', validate(v.scheduleCreate), async (req, res) => created(res, await schedules.create(req.data, req)));
r.post('/schedules/bulk', validate(v.scheduleBulk), async (req, res) => {
  const result = await schedules.createBulk(req.data, req);
  created(res, result, { message: `${result.created} schedule(s) created, ${result.skipped} skipped` });
});
r.get('/schedules/:id', validate(v.id), async (req, res) => ok(res, await schedules.get(req.data.id)));
r.patch('/schedules/:id', validate(v.scheduleUpdate), async (req, res) => ok(res, await schedules.update(req.data.id, req.data, req)));
r.post('/schedules/:id/cancel', validate(v.scheduleCancel), async (req, res) => {
  const result = await schedules.cancel(req.data.id, req.data.reason, req);
  ok(res, result, { message: `Schedule cancelled; ${result.cancelledBookings.length} reservation(s) cancelled and notified` });
});
r.post('/schedules/:id/complete', validate(v.id), async (req, res) => ok(res, await schedules.complete(req.data.id, req)));
r.get('/schedules/:id/manifest', validate(v.id), async (req, res) => manifest.print(req.data.id, res));
r.delete('/schedules/:id', validate(v.id), async (req, res) => {
  await schedules.remove(req.data.id, req);
  ok(res, null, { message: 'Schedule deleted' });
});

// ── Reservations ──
r.get('/bookings', validate(v.bookingList), async (req, res) => {
  const { items, meta } = await adminBookings.list(req.data);
  ok(res, items, { meta });
});
// Guests from another agency (added by staff; no amounts tracked) and the review link staff send by chat.
r.get('/partner-agencies', async (_req, res) => ok(res, await partnerGuests.agencies()));
r.post('/bookings/partner', validate(v.partnerGuestCreate), async (req, res) => created(res, await partnerGuests.create(req.data, req), { message: 'Guest added' }));
r.post('/bookings/:id/review-link', validate(v.id), async (req, res) => ok(res, await partnerGuests.reviewLink(req.data.id, req), { message: 'Review link ready' }));
r.get('/bookings/:id', validate(v.id), async (req, res) => ok(res, await adminBookings.get(req.data.id)));
r.patch('/bookings/:id/status', validate(v.bookingStatus), async (req, res) => {
  const b = await bookings.changeStatusByStaff(req.data.id, req.data.status, { req, remarks: req.data.remarks });
  const word = req.data.status === 'ACCEPTED' ? 'accepted: the customer was asked for the 50% deposit' : b.status.toLowerCase();
  ok(res, await adminBookings.get(b.id), { message: `Reservation ${word}` });
});
r.patch('/bookings/:id/meeting-place', validate(v.bookingMeetingPlace), async (req, res) => ok(res, await adminBookings.updateMeetingPlace(req.data.id, req.data.meetingPlace, req)));
r.patch('/bookings/:id/notes', validate(v.bookingNotes), async (req, res) => ok(res, await adminBookings.updateNotes(req.data.id, req.data.adminNotes, req)));
r.get('/bookings/:id/print', validate(v.id), async (req, res) => adminBookings.printSlip(req.data.id, res));
r.patch('/bookings/:id/pickup-time', validate(v.bookingPickupTime), async (req, res) => ok(res, await followups.setPickupTime(req.data.id, req.data.pickupTime, req), { message: 'Pick-up time saved' }));
// The customer's screenshot of their payment: private, so it is passed on only to signed-in staff.
r.get('/bookings/:id/payment-proof', validate(v.id), async (req, res) => {
  const proof = await followups.paymentProof(req.data.id);
  res.set({
    'Content-Type': proof.contentType,
    'Content-Disposition': `inline; filename="payment-${proof.referenceNo}.${proof.ext}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(proof.buffer);
});
r.post('/bookings/:id/payment-claim/dismiss', validate(v.id), async (req, res) => ok(res, await followups.dismissPaymentClaim(req.data.id, req), { message: 'Payment note cleared' }));
r.post('/bookings/:id/cancel-request', validate(v.bookingCancelRequest), async (req, res) => {
  const data = await followups.resolveCancelRequest(req.data.id, { approve: req.data.approve, remarks: req.data.remarks }, req);
  ok(res, data, { message: req.data.approve ? 'Reservation cancelled' : 'Request declined; the customer was told' });
});

// ── Cart reservations (several tours, one reference): act on the whole reservation ──
r.get('/trips/:id', validate(v.id), async (req, res) => ok(res, await adminTrips.get(req.data.id)));
r.patch('/trips/:id/status', validate(v.bookingStatus), async (req, res) => {
  const { trip, changed, skipped } = await adminTrips.changeStatus(req.data.id, req.data.status, { req, remarks: req.data.remarks });
  const word = req.data.status.toLowerCase();
  ok(res, trip, { message: skipped ? `${changed} tour(s) ${word}; ${skipped} left as they were` : `Reservation ${word}` });
});
r.post('/trips/:id/payments', validate(v.paymentCreate), async (req, res) => {
  const { trip } = await adminTrips.recordPayment(req.data.id, req.data, req);
  created(res, trip, { message: 'Payment recorded' });
});
r.get('/trips/:id/print', validate(v.id), async (req, res) => adminTrips.printSlip(req.data.id, res));

// ── Manual payments ──
r.get('/payments', validate(v.paymentList), async (req, res) => {
  const { items, meta } = await payments.list(req.data);
  ok(res, items, { meta });
});
r.get('/payments/outstanding', validate(v.outstanding), async (req, res) => {
  const { items, meta } = await payments.outstanding(req.data);
  ok(res, items, { meta });
});
r.post('/bookings/:id/payments', validate(v.paymentCreate), async (req, res) => {
  const result = await payments.record(req.data.id, { type: 'PAYMENT', ...req.data }, req);
  created(res, result, { message: result.payment.type === 'REFUND' ? 'Refund recorded' : 'Payment recorded' });
});
r.patch('/payments/:id', validate(v.paymentUpdate), async (req, res) => ok(res, await payments.update(req.data.id, req.data, req), { message: 'Payment updated' }));
r.post('/payments/:id/void', adminOnly, validate(v.paymentVoid), async (req, res) => ok(res, await payments.voidPayment(req.data.id, req.data.reason, req), { message: 'Payment voided' }));

// ── Customers (people who booked, grouped by email; there are no customer accounts) ──
r.get('/customers', validate(v.customerList), async (req, res) => {
  const { items, meta } = await users.listCustomers(req.data);
  ok(res, items, { meta });
});
r.get('/customers/detail', validate(v.customerDetail), async (req, res) => ok(res, await users.getCustomer(req.data.email)));
// Data Privacy Act: erase a customer's personal details on request (financial records are kept).
r.post('/customers/erase', adminOnly, validate(v.customerErase), async (req, res) => ok(res, await privacy.eraseCustomer(req.data.email, req), { message: 'Personal details erased' }));

// ── Staff accounts (ADMIN) ──
r.get('/staff', async (_req, res) => ok(res, await users.listStaff())); // staff can see who to assign inquiries to
r.post('/staff', adminOnly, validate(v.staffCreate), async (req, res) => created(res, await users.createStaff(req.data, req)));
r.patch('/staff/:id', adminOnly, validate(v.staffUpdate), async (req, res) => ok(res, await users.updateStaff(req.data.id, req.data, req)));

// ── Inquiries ──
r.get('/inquiries', validate(v.inquiryList), async (req, res) => {
  const { items, meta } = await inquiries.list(req.data);
  ok(res, items, { meta });
});
r.get('/inquiries/:id', validate(v.id), async (req, res) => ok(res, await inquiries.get(req.data.id)));
r.patch('/inquiries/:id', validate(v.inquiryUpdate), async (req, res) => ok(res, await inquiries.update(req.data.id, req.data, req), { message: req.data.response ? 'Reply sent' : 'Inquiry updated' }));
r.patch('/inquiries/:id/archive', validate(v.inquiryArchive), async (req, res) => ok(res, await inquiries.setArchived(req.data.id, req.data.archived, req)));

// ── Reviews & testimonials ──
// The secret review link for travelers (admin only): copy it, or make a new one so the old one stops working.
r.get('/review-link', adminOnly, async (req, res) => ok(res, await reviewLink.get(req)));
r.post('/review-link/renew', adminOnly, async (req, res) => ok(res, await reviewLink.renew(req), { message: 'New review link made. The old link no longer works.' }));
r.get('/reviews', validate(v.reviewList), async (req, res) => {
  const { items, meta } = await reviews.list(req.data);
  ok(res, items, { meta });
});
r.post('/reviews', validate(v.testimonialCreate), async (req, res) => created(res, await reviews.createTestimonial(req.data, req)));
r.patch('/reviews/:id', validate(v.reviewUpdate), async (req, res) => ok(res, await reviews.moderate(req.data.id, req.data, req)));
r.delete('/reviews/:id', validate(v.id), async (req, res) => {
  await reviews.remove(req.data.id, req);
  ok(res, null, { message: 'Testimonial deleted' });
});

// ── Website settings (ADMIN) ──
r.get('/settings', adminOnly, async (_req, res) => ok(res, await settings.getAll()));
// ── Database storage (ADMIN): sizes, and clean-up of old notifications / activity log ──
r.get('/storage', adminOnly, async (_req, res) => ok(res, await storage.usage()));
r.post('/storage/clean-up', adminOnly, async (req, res) => ok(res, await storage.cleanUp(req), { message: 'Clean-up finished' }));
// ── Delete past reservations (ADMIN): pick dates, tick reservations, delete them for good ──
r.get('/past-reservations', adminOnly, validate(v.pastBookingList), async (req, res) => ok(res, await pastBookings.list(req.data)));
r.post('/past-reservations/delete', adminOnly, validate(v.pastBookingDelete), async (req, res) => {
  const result = await pastBookings.removeMany(req.data.ids, req);
  ok(res, result, { message: `${result.deleted} reservation${result.deleted === 1 ? '' : 's'} deleted` });
});
r.put('/settings/:key', adminOnly, validate(v.settingUpdate), async (req, res) => ok(res, await settings.update(req.params.key, req.body, req), { message: 'Settings saved' }));
r.post('/uploads', adminOnly, one, verifyImageSignature, async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Please choose an image');
  created(res, await settings.uploadAsset(req.file, req));
});

// ── Reports (ADMIN) ──
r.get('/reports/:type', adminOnly, validate(v.report), async (req, res) => {
  const report = await reports.run(req.data.type, req.data);
  const format = req.data.format ?? 'json';
  if (format === 'json') return ok(res, report);
  const companyInfo = (await prisma.websiteSetting.findUnique({ where: { key: 'company' } }))?.value ?? {};
  const company = companyInfo.name ?? AGENCY_NAME;
  const filename = `${req.data.type}-${localYmd()}.${format}`;
  await prisma.activityLog.create({ data: { userId: req.user.id, action: 'REPORT_EXPORTED', entityType: 'Report', details: { type: req.data.type, format }, ipAddress: req.ip?.slice(0, 45) } });
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(reports.toCsv(report));
  }
  if (format === 'xlsx') {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(Buffer.from(await reports.toXlsx(report, company)));
  }
  reports.toPdf(report, { ...companyInfo, name: company }, res, filename);
});

// ── Activity log (ADMIN) ──
r.get('/activity-logs', adminOnly, validate(v.activityList), async (req, res) => {
  const pg = paginate(req.data, 50);
  const q = req.data;
  const where = {
    ...(q.userId && { userId: q.userId }),
    ...(q.action && { action: { contains: q.action } }),
    ...(q.entityType && { entityType: q.entityType }),
    ...(q.entityId && { entityId: q.entityId }),
    ...((q.from || q.to) && { createdAt: { ...(q.from && { gte: new Date(`${q.from}T00:00:00+08:00`) }), ...(q.to && { lte: new Date(`${q.to}T23:59:59.999+08:00`) }) } }),
  };
  const [rows, total] = await Promise.all([
    prisma.activityLog.findMany({ where, include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } }, orderBy: { createdAt: 'desc' }, skip: pg.skip, take: pg.take }),
    prisma.activityLog.count({ where }),
  ]);
  ok(res, rows.map((l) => ({ id: l.id, action: l.action, entityType: l.entityType, entityId: l.entityId, details: l.details, ipAddress: l.ipAddress, createdAt: l.createdAt, user: s.userRef(l.user) })), { meta: pageMeta(pg, total) });
});

module.exports = r;
