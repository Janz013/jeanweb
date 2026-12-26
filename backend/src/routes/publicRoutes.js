/** Contact form, guest reviews, and in-app notifications (staff). */
const { Router } = require('express');
const { body, header, query, param } = require('express-validator');
const prisma = require('../config/prisma');
const validate = require('../middleware/validate');
const { authenticate, optionalAuth } = require('../middleware/authenticate');
const { inquiryLimiter, trackLimiter, reviewLinkLimiter } = require('../middleware/rateLimiters');
const c = require('../validators/common');
const { reference } = require('../validators/booking');
const inquiryService = require('../services/inquiryService');
const reviewService = require('../services/reviewService');
const reviewLink = require('../services/reviewLinkService');
const s = require('../utils/serializers');
const { ok, created } = require('../utils/respond');
const { paginate, pageMeta } = require('../utils/pagination');
const ApiError = require('../utils/ApiError');

const r = Router();

// ── Contact form ──
r.post(
  '/inquiries',
  inquiryLimiter,
  optionalAuth,
  validate([
    c.requiredText('name', 'Name', 200),
    c.email(),
    c.phone().optional({ values: 'falsy' }),
    c.requiredText('subject', 'Subject', 200),
    c.requiredText('message', 'Message', 5000),
    // Honeypot: real users never fill this hidden field.
    body('website').optional().isEmpty().withMessage('Spam detected'),
  ]),
  async (req, res) => {
    await inquiryService.create(req.data, req.user);
    created(res, null, { message: 'Thank you! We received your message and will get back to you soon.' });
  }
);

// ── Reviews ──
const reviewFields = [
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1 to 5').toInt(),
  c.optionalText('title', 200),
  c.optionalText('comment', 3000),
  c.optionalText('reviewerName', 150),
];

r.post(
  '/bookings/track/:referenceNo/review',
  trackLimiter,
  validate([reference(param), header('x-booking-token').isString().trim().isLength({ min: 20, max: 200 }), ...reviewFields]),
  async (req, res) => {
    created(res, await reviewService.createByGuest(req.data.referenceNo, req.data['x-booking-token'], req.data), { message: 'Thank you! Your review will appear once approved.' });
  }
);

// ── Review links (/review/<key>): the admin's general link, or a reservation's group link ──
const linkKey = param('key').isString().trim().isLength({ min: 10, max: 100 }).withMessage('This review link is not complete');
r.get('/review-link/:key', trackLimiter, validate([linkKey]), async (req, res) => ok(res, await reviewLink.info(req.data.key)));
r.post(
  '/review-link/:key/reviews',
  reviewLinkLimiter,
  validate([
    linkKey,
    body('tourPackageId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Choose a tour').toInt(), // general link only
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Please choose a rating').toInt(),
    c.requiredText('reviewerName', 'Your name', 150),
    c.optionalText('title', 200),
    c.optionalText('comment', 3000),
    body('website').optional().isEmpty().withMessage('Spam detected'), // honeypot
  ]),
  async (req, res) => created(res, await reviewLink.create(req.data.key, req.data), { message: 'Thank you! Your review will appear once approved.' })
);

// ── Notifications (logged-in staff and admins) ──
r.get('/notifications', authenticate, validate([...c.pageQuery, query('unread').optional().isBoolean().toBoolean()]), async (req, res) => {
  const pg = paginate(req.data, 20);
  const where = { userId: req.user.id, ...(req.data.unread && { readAt: null }) };
  const [rows, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: pg.skip, take: pg.take }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: req.user.id, readAt: null } }),
  ]);
  ok(res, rows.map(s.notification), { meta: { ...pageMeta(pg, total), unread } });
});

r.patch('/notifications/read-all', authenticate, async (req, res) => {
  const { count } = await prisma.notification.updateMany({ where: { userId: req.user.id, readAt: null }, data: { readAt: new Date() } });
  ok(res, { updated: count });
});

r.patch('/notifications/:id/read', authenticate, validate([c.idParam()]), async (req, res) => {
  // Scoped to the owner: someone else's notification id is "not found".
  const { count } = await prisma.notification.updateMany({ where: { id: req.data.id, userId: req.user.id }, data: { readAt: new Date() } });
  if (!count) throw ApiError.notFound('Notification not found');
  ok(res, null);
});

module.exports = r;
