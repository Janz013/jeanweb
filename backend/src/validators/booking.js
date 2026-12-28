const { body, header, param } = require('express-validator');
const c = require('./common');

const reference = (loc = param, field = 'referenceNo') =>
  loc(field).trim().toUpperCase().matches(/^[A-Z0-9]{2,10}-[A-Z0-9-]{4,24}$/).withMessage('Enter a valid reference number');

const create = [
  header('idempotency-key').isString().trim().matches(/^[A-Za-z0-9_-]{8,64}$/).withMessage('Missing or invalid Idempotency-Key header'),
  body('scheduleId').isInt({ min: 1 }).withMessage('Please choose a schedule').toInt(),
  body('numTravelers').isInt({ min: 1, max: 50 }).withMessage('Number of travelers must be between 1 and 50').toInt(),
  body('tourType').optional().isIn(['JOINERS', 'PRIVATE']).withMessage('Choose joiners or private'),
  body('vehicleId').optional({ values: 'falsy' }).isString().isLength({ max: 16 }).withMessage('Choose a vehicle'),
  // Only the lead traveler's details are needed; when `travelers` is left out the lead is the contact person.
  body('travelers').optional().isArray({ min: 1, max: 50 }).withMessage('Traveler details must be a list'),
  body('travelers.*.fullName').isString().trim().notEmpty().withMessage('Traveler name is required').bail().isLength({ max: 200 }),
  body('travelers.*.guestType').optional().isIn(['ADULT', 'CHILD', 'INFANT']),
  c.dateYmd('travelers.*.birthDate', 'Birth date').optional({ values: 'falsy' }),
  body('travelers.*.gender').optional({ values: 'falsy' }).isString().trim().isLength({ max: 20 }),
  body('travelers.*.nationality').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
  // Contact details are required (checked together in the service so all missing fields are reported).
  body('contact').optional().isObject(),
  body('contact.name').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
  c.email('contact.email').optional({ values: 'falsy' }),
  c.phone('contact.phone').optional({ values: 'falsy' }),
  c.optionalText('specialRequests', 1000),
  c.optionalText('meetingPlace', 255),
  // Consent: the customer must tick "I agree to the Terms of Booking and the Privacy Policy".
  body('acceptTerms').custom((v) => v === true || v === 'true').withMessage('Please agree to the Terms of Booking and the Privacy Policy'),
  // Honeypot: a hidden field people never fill in.
  body('website').optional().isEmpty().withMessage('Spam detected'),
];

/** Several tours in one checkout. Only the lead traveler's contact details are needed. */
const tripCreate = [
  header('idempotency-key').isString().trim().matches(/^[A-Za-z0-9_-]{8,64}$/).withMessage('Missing or invalid Idempotency-Key header'),
  body('items').isArray({ min: 1, max: 5 }).withMessage('Add between 1 and 5 tours to your trip'),
  body('items.*.scheduleId').isInt({ min: 1 }).withMessage('Please choose a schedule').toInt(),
  body('items.*.numTravelers').isInt({ min: 1, max: 50 }).withMessage('Number of travelers must be between 1 and 50').toInt(),
  body('items.*.tourType').optional().isIn(['JOINERS', 'PRIVATE']).withMessage('Choose joiners or private'),
  body('items.*.vehicleId').optional({ values: 'falsy' }).isString().isLength({ max: 16 }).withMessage('Choose a vehicle'),
  c.optionalText('items.*.meetingPlace', 255),
  body('contact').optional().isObject(),
  body('contact.name').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
  c.email('contact.email').optional({ values: 'falsy' }),
  c.phone('contact.phone').optional({ values: 'falsy' }),
  c.optionalText('specialRequests', 1000),
  // Consent: the customer must tick "I agree to the Terms of Booking and the Privacy Policy".
  body('acceptTerms').custom((v) => v === true || v === 'true').withMessage('Please agree to the Terms of Booking and the Privacy Policy'),
  body('website').optional().isEmpty().withMessage('Spam detected'),
];

module.exports = {
  reference,
  create,
  tripCreate,
  tripGet: [reference(), header('x-booking-token').isString().trim().isLength({ min: 20, max: 200 }).withMessage('Missing access token')],
  trackGet: [reference(), header('x-booking-token').isString().trim().isLength({ min: 20, max: 200 }).withMessage('Missing access token')],
  trackCancel: [reference(), header('x-booking-token').isString().trim().isLength({ min: 20, max: 200 }).withMessage('Missing access token'), c.optionalText('reason', 500)],
  lookup: [reference(body), c.email()],
  trackPaymentClaim: [
    reference(),
    header('x-booking-token').isString().trim().isLength({ min: 20, max: 200 }).withMessage('Missing access token'),
    // Optional when a screenshot is sent (the service checks that one of them is there).
    body('reference').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }).withMessage('Must be 120 characters or fewer'),
    body('amount').optional({ values: 'falsy' }).isFloat({ gt: 0, max: 100000000 }).withMessage('Enter the amount you paid').toFloat(),
    c.optionalText('note', 500),
  ],
  trackCancelRequest: [reference(), header('x-booking-token').isString().trim().isLength({ min: 20, max: 200 }).withMessage('Missing access token'), c.optionalText('reason', 500)],
  trackMeetingPlace: [
    reference(),
    header('x-booking-token').isString().trim().isLength({ min: 20, max: 200 }).withMessage('Missing access token'),
    body('meetingPlace').exists().withMessage('Enter a pick-up location, or leave it empty').bail().optional({ values: 'null' }).isString().trim().isLength({ max: 255 }).withMessage('Must be 255 characters or fewer'),
  ],
};
