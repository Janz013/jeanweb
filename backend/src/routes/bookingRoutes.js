/**
 * Public reservations. There are no customer accounts: anyone can reserve, and opens their
 * reservation later with the reference number + the private link emailed to them.
 */
const { Router } = require('express');
const ctrl = require('../controllers/bookingController');
const v = require('../validators/booking');
const validate = require('../middleware/validate');
const { bookingLimiter, lookupLimiter, trackLimiter } = require('../middleware/rateLimiters');
const { upload, verifyImageSignature } = require('../middleware/upload');

const r = Router();

r.post('/', bookingLimiter, validate(v.create), ctrl.create);
// Several tours in one checkout (all or nothing).
r.post('/trips', bookingLimiter, validate(v.tripCreate), ctrl.createTrip);
r.get('/trips/:referenceNo', trackLimiter, validate(v.tripGet), ctrl.tripGet);

// Reference + private token (X-Booking-Token header).
r.post('/track/lookup', lookupLimiter, validate(v.lookup), ctrl.lookup);
r.get('/track/:referenceNo', trackLimiter, validate(v.trackGet), ctrl.trackGet);
r.post('/track/:referenceNo/cancel', trackLimiter, validate(v.trackCancel), ctrl.trackCancel);
r.patch('/track/:referenceNo/meeting-place', trackLimiter, validate(v.trackMeetingPlace), ctrl.trackMeetingPlace);
// JSON, or a form with an optional screenshot of the payment ("proof").
r.post('/track/:referenceNo/payment-claim', trackLimiter, upload.single('proof'), verifyImageSignature, validate(v.trackPaymentClaim), ctrl.trackPaymentClaim);
r.post('/track/:referenceNo/cancel-request', trackLimiter, validate(v.trackCancelRequest), ctrl.trackCancelRequest);

module.exports = r;
