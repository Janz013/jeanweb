const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

const make = (windowMinutes, limit, message) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test' && !process.env.TEST_RATE_LIMITS,
    handler: (_req, res) => res.status(429).json({ success: false, message }),
  });

module.exports = {
  // Login / register / password reset: brute-force protection.
  authLimiter: make(15, 20, 'Too many attempts. Please try again in a few minutes.'),
  // Guest "find my reservation" + forgot password: prevents probing.
  lookupLimiter: make(15, 5, 'Too many requests. Please try again later.'),
  // Guest tracking page views / cancellations (token-protected; looser than lookup).
  trackLimiter: make(15, 60, 'Too many requests. Please try again later.'),
  // Reservation submissions.
  bookingLimiter: make(60, 20, 'Too many reservation attempts. Please try again later.'),
  // Reviews sent from the secret review link (a whole tour group may share one hotel Wi-Fi).
  reviewLinkLimiter: make(60, 40, 'Too many reviews sent. Please try again later.'),
  // Contact form.
  inquiryLimiter: make(60, 10, 'Too many messages sent. Please try again later.'),
};
