const { body, query, param } = require('express-validator');
const c = require('./common');

const status = (field = 'status', values = ['ACTIVE', 'INACTIVE', 'ARCHIVED'], loc = body) => loc(field).isIn(values).withMessage(`Must be one of: ${values.join(', ')}`);
const optInt = (field, loc = query) => loc(field).optional().isInt({ min: 1 }).toInt();
const BOOKING_STATUSES = ['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED'];
const PAYMENT_STATUSES = ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'REFUNDED'];
const METHODS = ['CASH', 'GCASH', 'MAYA', 'BANK_TRANSFER', 'WISE', 'OTHER'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const destinationFields = (required) => [
  required ? c.requiredText('name', 'Name', 150) : c.requiredText('name', 'Name', 150).optional(),
  c.optionalText('country', 100),
  c.optionalText('region', 100),
  c.optionalText('city', 100),
  c.optionalText('shortDescription', 500),
  c.optionalText('description', 20000),
  c.bool('isFeatured').optional(),
  status().optional(),
];

const tourFields = (required) => {
  const req = (chain) => (required ? chain : chain.optional());
  return [
    req(c.requiredText('title', 'Title', 200)),
    req(body('destinationId').isInt({ min: 1 }).withMessage('Choose a destination').toInt()),
    // Tours need a category; van transfers don't (checked in the service, which knows the type).
    body('categoryId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Choose a category').toInt(),
    body('kind').optional().isIn(['TOUR', 'VAN']).withMessage('Choose tour package or van transfer'),
    c.optionalText('routeFrom', 150),
    c.optionalText('travelTime', 100),
    body('dailyDepartureTimes').optional({ values: 'null' }).isArray({ max: 12 }).withMessage('Up to 12 departure times'),
    body('dailyDepartureTimes.*').matches(TIME).withMessage('Time must be HH:mm (24-hour)'),
    req(c.money('price', 'Price')),
    c.bool('offersJoiners').optional(),
    c.bool('offersPrivate').optional(),
    c.money('privatePrice', 'Private price').optional({ values: 'null' }),
    body('privateVehicles').optional({ values: 'null' }).isArray({ max: 10 }).withMessage('Up to 10 vehicles'),
    body('privateVehicles.*.id').optional({ values: 'falsy' }).isString().matches(/^[A-Za-z0-9_-]{4,16}$/),
    c.requiredText('privateVehicles.*.name', 'Vehicle name', 100),
    c.money('privateVehicles.*.price', 'Vehicle price'),
    req(body('durationDays').isInt({ min: 1, max: 60 }).withMessage('Duration must be 1–60 days').toInt()),
    body('durationNights').optional().isInt({ min: 0, max: 60 }).toInt(),
    body('minTravelers').optional().isInt({ min: 1, max: 50 }).toInt(),
    body('maxTravelersPerBooking').optional().isInt({ min: 1, max: 50 }).toInt(),
    body('cancellationCutoffDays').optional().isInt({ min: 0, max: 90 }).toInt(),
    c.bool('dailyDepartures').optional(),
    body('dailyDepartureTime').optional({ values: 'null' }).custom((v) => v === '' || TIME.test(v)).withMessage('Time must be HH:mm (24-hour)').customSanitizer((v) => v || null),
    body('bookAheadDays').optional().isInt({ min: 7, max: 730 }).withMessage('Choose 7 to 730 days').toInt(),
    body('dailyCapacity').optional().isInt({ min: 1, max: 1000 }).withMessage('Seats must be 1–1000').toInt(),
    c.optionalText('shortDescription', 500),
    c.optionalText('description', 20000),
    c.optionalText('travelRequirements', 5000),
    c.optionalText('whatToBring', 3000),
    body('faqs').optional({ values: 'null' }).isArray({ max: 30 }).withMessage('FAQs must be a list of up to 30'),
    body('faqs.*.question').isString().trim().notEmpty().withMessage('Each FAQ needs a question').isLength({ max: 300 }),
    body('faqs.*.answer').isString().trim().notEmpty().withMessage('Each FAQ needs an answer').isLength({ max: 3000 }),
    c.optionalText('meetingPoint', 255),
    c.bool('isFeatured').optional(),
    status().optional(),
    body('inclusions').optional().isArray({ max: 50 }),
    body('inclusions.*').isString().trim().notEmpty().isLength({ max: 255 }),
    body('exclusions').optional().isArray({ max: 50 }),
    body('exclusions.*').isString().trim().notEmpty().isLength({ max: 255 }),
    body('itinerary').optional().isArray({ max: 60 }),
    body('itinerary.*.dayNumber').optional().isInt({ min: 1, max: 60 }).toInt(),
    body('itinerary.*.time')
      .optional({ values: 'falsy' })
      .matches(/^([01]\d|2[0-3]):[0-5]\d$/)
      .withMessage('Enter a time such as 07:30'),
    body('itinerary.*.title').isString().trim().notEmpty().withMessage('Each itinerary day needs a title').isLength({ max: 200 }),
    body('itinerary.*.description').optional({ values: 'null' }).isString().isLength({ max: 5000 }),
    body('itinerary.*.meals').optional({ values: 'null' }).isString().isLength({ max: 100 }),
    body('itinerary.*.accommodation').optional({ values: 'null' }).isString().isLength({ max: 200 }),
  ];
};

const imageMeta = [c.optionalText('altText', 255), c.optionalText('caption', 255), c.bool('showInGallery').optional(), body('sortOrder').optional().isInt({ min: 0, max: 10000 }).toInt()];

module.exports = {
  id: [c.idParam()],
  listQuery: [...c.pageQuery, query('q').optional().isString().trim().isLength({ max: 100 }), status('status', ['ACTIVE', 'INACTIVE', 'ARCHIVED'], query).optional()],

  destinationCreate: destinationFields(true),
  destinationUpdate: [c.idParam(), ...destinationFields(false)],
  categoryCreate: [c.requiredText('name', 'Name', 100), c.optionalText('description', 500), status().optional()],
  categoryUpdate: [c.idParam(), c.requiredText('name', 'Name', 100).optional(), c.optionalText('description', 500), status().optional()],

  tourList: [...c.pageQuery, query('q').optional().isString().trim().isLength({ max: 100 }), status('status', ['ACTIVE', 'INACTIVE', 'ARCHIVED'], query).optional(), optInt('destinationId'), optInt('categoryId'), query('kind').optional().isIn(['TOUR', 'VAN'])],
  tourCreate: tourFields(true),
  tourUpdate: [c.idParam(), ...tourFields(false)],

  imagesAdd: [c.idParam(), ...imageMeta],
  imageUpdate: [param('type').isIn(['destination', 'tour']), c.idParam(), ...imageMeta],
  imageDelete: [param('type').isIn(['destination', 'tour']), c.idParam()],
  galleryList: [optInt('destinationId'), optInt('tourPackageId'), query('showInGallery').optional().isBoolean().toBoolean()],

  scheduleList: [...c.pageQuery, optInt('tourPackageId'), query('status').optional().isIn(['OPEN', 'CLOSED', 'CANCELLED', 'COMPLETED']), c.dateYmd('from', 'From', query).optional(), c.dateYmd('to', 'To', query).optional(), query('upcoming').optional().isBoolean().toBoolean(), query('all').optional().isBoolean().toBoolean()],
  scheduleCreate: [
    body('tourPackageId').isInt({ min: 1 }).withMessage('Choose a tour').toInt(),
    c.dateYmd('departureDate', 'Departure date'),
    c.dateYmd('returnDate', 'Return date').optional({ values: 'falsy' }),
    body('departureTime').optional({ values: 'falsy' }).matches(TIME).withMessage('Time must be HH:mm (24-hour)'),
    body('maxCapacity').optional().isInt({ min: 1, max: 1000 }).withMessage('Capacity must be 1–1000').toInt(),
    c.money('priceOverride', 'Price').optional({ values: 'null' }),
    c.optionalText('notes', 500),
  ],
  scheduleBulk: [
    body('tourPackageId').isInt({ min: 1 }).toInt(),
    c.dateYmd('startDate', 'Start date'),
    c.dateYmd('endDate', 'End date'),
    body('weekdays').optional().isArray({ max: 7 }),
    body('weekdays.*').isInt({ min: 0, max: 6 }).toInt(),
    body('departureTime').optional({ values: 'falsy' }).matches(TIME).withMessage('Time must be HH:mm (24-hour)'),
    body('maxCapacity').optional().isInt({ min: 1, max: 1000 }).toInt(),
    c.money('priceOverride', 'Price').optional({ values: 'null' }),
    c.optionalText('notes', 500),
  ],
  scheduleUpdate: [
    c.idParam(),
    c.dateYmd('departureDate', 'Departure date').optional(),
    c.dateYmd('returnDate', 'Return date').optional({ values: 'null' }),
    body('departureTime').optional({ values: 'null' }).custom((v) => v === '' || TIME.test(v)).withMessage('Time must be HH:mm (24-hour)'),
    body('maxCapacity').optional().isInt({ min: 1, max: 1000 }).toInt(),
    body('priceOverride').optional({ values: 'null' }).custom((v) => /^\d{1,10}(\.\d{1,2})?$/.test(String(v))).withMessage('Invalid amount').customSanitizer((v) => Number(v).toFixed(2)),
    body('status').optional().isIn(['OPEN', 'CLOSED']),
    c.optionalText('notes', 500),
  ],
  scheduleCancel: [c.idParam(), c.optionalText('reason', 500)],
  scheduleCalendar: [optInt('tourPackageId'), query('month').matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('Use YYYY-MM')],
  scheduleAvailability: [
    body('tourPackageId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
    body('dates').isArray({ min: 1, max: 62 }).withMessage('Choose 1 to 62 dates'),
    c.dateYmd('dates.*', 'Date'),
    c.bool('available'),
  ],

  bookingList: [
    ...c.pageQuery,
    query('q').optional().isString().trim().isLength({ max: 100 }),
    query('status').optional().isIn(BOOKING_STATUSES),
    query('paymentStatus').optional().isIn(PAYMENT_STATUSES),
    optInt('tourPackageId'), optInt('scheduleId'),
    c.email('contactEmail', query).optional(),
    c.dateYmd('travelFrom', 'Travel from', query).optional(), c.dateYmd('travelTo', 'Travel to', query).optional(),
    c.dateYmd('createdFrom', 'Booked from', query).optional(), c.dateYmd('createdTo', 'Booked to', query).optional(),
    query('sort').optional().isIn(['newest', 'oldest', 'travel_asc', 'travel_desc']),
    query('flag').optional().isIn(['payment_claim', 'cancel_request']),
  ],
  bookingStatus: [c.idParam(), body('status').isIn(['ACCEPTED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED']).withMessage('Invalid status'), c.optionalText('remarks', 500)],
  bookingMeetingPlace: [c.idParam(), body('meetingPlace').exists().bail().optional({ values: 'null' }).isString().trim().isLength({ max: 255 }).withMessage('Must be 255 characters or fewer')],
  bookingNotes: [c.idParam(), body('adminNotes').optional({ values: 'null' }).isString().isLength({ max: 5000 })],
  bookingPickupTime: [c.idParam(), body('pickupTime').exists().withMessage('Enter a pick-up time, or leave it empty').bail().optional({ values: 'null' }).matches(/^([01]\d|2[0-3]):[0-5]\d$/).withMessage('Use a time like 07:30')],
  pastBookingList: [c.dateYmd('from', 'From', query).optional({ values: 'falsy' }), c.dateYmd('to', 'To', query)],
  pastBookingDelete: [body('ids').isArray({ min: 1, max: 500 }).withMessage('Tick between 1 and 500 reservations'), body('ids.*').isInt({ min: 1 }).withMessage('Invalid reservation').toInt()],
  partnerGuestCreate: [
    c.requiredText('partnerAgency', 'Agency', 150),
    body('tourPackageId').isInt({ min: 1 }).withMessage('Choose a tour or van transfer').toInt(),
    c.dateYmd('travelDate', 'Date'),
    body('departureTime').optional({ values: 'falsy' }).matches(TIME).withMessage('Use a time like 07:30'),
    body('tourType').optional({ values: 'falsy' }).isIn(['JOINERS', 'PRIVATE']).withMessage('Choose joiners or private'),
    body('numTravelers').isInt({ min: 1, max: 100 }).withMessage('Enter 1 to 100 travelers').toInt(),
    c.requiredText('contact.name', 'Guest name', 200),
    c.email('contact.email').optional({ values: 'falsy' }),
    c.phone('contact.phone').optional({ values: 'falsy' }),
    c.optionalText('meetingPlace', 255),
    c.optionalText('adminNotes', 5000),
  ],
  bookingCancelRequest: [c.idParam(), body('approve').isBoolean().withMessage('Approve or decline').toBoolean(), c.optionalText('remarks', 500)],

  paymentCreate: [
    c.idParam(),
    body('type').optional().isIn(['PAYMENT', 'REFUND']),
    c.money('amount', 'Amount'),
    body('method').isIn(METHODS).withMessage('Choose a payment method'),
    c.dateYmd('paymentDate', 'Payment date'),
    c.optionalText('transactionReference', 100),
    c.optionalText('notes', 500),
  ],
  paymentUpdate: [c.idParam(), c.money('amount', 'Amount').optional(), body('method').optional().isIn(METHODS), c.dateYmd('paymentDate', 'Payment date').optional(), c.optionalText('transactionReference', 100), c.optionalText('notes', 500)],
  paymentVoid: [c.idParam(), c.requiredText('reason', 'Reason', 500)],
  paymentList: [
    ...c.pageQuery, optInt('bookingId'), optInt('recordedById'),
    query('reference').optional().isString().trim().isLength({ max: 30 }),
    query('method').optional().isIn(METHODS), query('type').optional().isIn(['PAYMENT', 'REFUND']),
    c.dateYmd('from', 'From', query).optional(), c.dateYmd('to', 'To', query).optional(),
    query('includeVoided').optional().isBoolean().toBoolean(),
  ],
  outstanding: [...c.pageQuery, optInt('tourPackageId'), c.dateYmd('from', 'From', query).optional(), c.dateYmd('to', 'To', query).optional()],

  customerList: [...c.pageQuery, query('q').optional().isString().trim().isLength({ max: 100 })],
  customerDetail: [c.email('email', query)],
  customerErase: [c.email(), body('confirm').custom((v) => v === true).withMessage('Confirm that you want to erase this customer’s details')],
  staffCreate: [c.name('firstName', 'First name'), c.name('lastName', 'Last name'), c.email(), c.phone().optional({ values: 'falsy' }), c.password(), body('role').isIn(['ADMIN', 'STAFF'])],
  staffUpdate: [c.idParam(), c.name('firstName', 'First name').optional(), c.name('lastName', 'Last name').optional(), c.phone().optional({ values: 'falsy' }), c.password().optional(), body('role').optional().isIn(['ADMIN', 'STAFF']), body('status').optional().isIn(['ACTIVE', 'INACTIVE'])],

  inquiryList: [...c.pageQuery, query('q').optional().isString().trim().isLength({ max: 100 }), query('status').optional().isIn(['NEW', 'IN_PROGRESS', 'RESOLVED']), optInt('assignedToId'), query('archived').optional().isBoolean().toBoolean()],
  inquiryUpdate: [c.idParam(), body('status').optional().isIn(['NEW', 'IN_PROGRESS', 'RESOLVED']), body('assignedToId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(), c.optionalText('response', 5000)],
  inquiryArchive: [c.idParam(), c.bool('archived')],

  reviewList: [...c.pageQuery, query('status').optional().isIn(['PENDING', 'APPROVED', 'HIDDEN']), optInt('tourPackageId'), query('featured').optional().isBoolean().toBoolean(), query('source').optional().isIn(['ADMIN', 'BOOKING', 'LINK'])],
  testimonialCreate: [c.requiredText('reviewerName', 'Name', 150), body('rating').isInt({ min: 1, max: 5 }).toInt(), c.optionalText('title', 200), c.optionalText('comment', 3000), body('tourPackageId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(), c.bool('isFeatured').optional()],
  reviewUpdate: [c.idParam(), body('status').optional().isIn(['PENDING', 'APPROVED', 'HIDDEN']), c.bool('isFeatured').optional(), c.optionalText('adminReply', 3000), body('reviewerName').optional().isString().withMessage('Name is required').trim().isLength({ min: 1, max: 150 }).withMessage('Use 1–150 characters'), body('rating').optional().isInt({ min: 1, max: 5 }).toInt(), c.optionalText('title', 200), c.optionalText('comment', 3000)],

  settingUpdate: [param('key').isIn(['company', 'social', 'branding', 'about', 'homepage', 'cancellation_policy', 'payment_instructions', 'booking', 'legal']), body().isObject()],

  report: [
    param('type').isIn(['bookings', 'monthly-reservations', 'annual-reservations', 'popular-destinations', 'popular-packages', 'customers', 'payments', 'revenue']),
    query('format').optional().isIn(['json', 'csv', 'xlsx', 'pdf']),
    c.dateYmd('from', 'From', query).optional(), c.dateYmd('to', 'To', query).optional(),
    query('year').optional().isInt({ min: 2000, max: 2100 }).toInt(),
    query('status').optional().isIn(BOOKING_STATUSES), optInt('tourPackageId'),
    query('method').optional().isIn(METHODS), query('includeVoided').optional().isBoolean().toBoolean(),
  ],
  activityList: [...c.pageQuery, optInt('userId'), query('action').optional().isString().trim().isLength({ max: 100 }), query('entityType').optional().isString().trim().isLength({ max: 50 }), optInt('entityId'), c.dateYmd('from', 'From', query).optional(), c.dateYmd('to', 'To', query).optional()],
};
