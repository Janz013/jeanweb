const svc = require('../services/bookingService');
const trips = require('../services/tripService');
const followups = require('../services/bookingFollowupService');
const { ok, created } = require('../utils/respond');
const s = require('../utils/serializers');

const LOOKUP_MESSAGE = 'If the reference number and email match a reservation, we sent a private link to that email address.';

module.exports = {
  async create(req, res) {
    const { booking, guestToken, duplicate } = await svc.createBooking(req.data, { idempotencyKey: req.data['idempotency-key'] });
    const data = { booking: s.booking(booking), guestAccessToken: guestToken };
    if (duplicate) return ok(res, data, { message: 'Reservation already submitted' });
    created(res, data, { message: 'Reservation submitted' });
  },

  async trackGet(req, res) {
    ok(res, s.booking(await svc.getByGuestToken(req.data.referenceNo, req.data['x-booking-token'])));
  },

  async trackCancel(req, res) {
    const b = await svc.cancelByGuest(req.data.referenceNo, req.data['x-booking-token'], req.data.reason);
    ok(res, s.booking(b), { message: 'Reservation cancelled' });
  },

  async trackMeetingPlace(req, res) {
    const b = await svc.setMeetingPlaceByGuest(req.data.referenceNo, req.data['x-booking-token'], req.data.meetingPlace);
    ok(res, s.booking(b), { message: 'Pick-up location saved' });
  },

  async trackPaymentClaim(req, res) {
    const b = await followups.claimPayment(req.data.referenceNo, req.data['x-booking-token'], { reference: req.data.reference?.trim() || null, amount: req.data.amount ?? null, note: req.data.note, proof: req.file ?? null });
    ok(res, s.booking(b), { message: 'Thank you! We will check your payment and confirm it by email.' });
  },

  async trackCancelRequest(req, res) {
    const b = await followups.requestCancellation(req.data.referenceNo, req.data['x-booking-token'], req.data.reason);
    ok(res, s.booking(b), { message: 'Cancellation request sent' });
  },

  async createTrip(req, res) {
    const { trip, guestToken, duplicate } = await trips.createTrip(req.data, { idempotencyKey: req.data['idempotency-key'] });
    const data = { trip: s.trip(trip), guestAccessToken: guestToken };
    if (duplicate) return ok(res, data, { message: 'Trip already submitted' });
    created(res, data, { message: 'Trip submitted' });
  },

  async tripGet(req, res) {
    ok(res, s.trip(await trips.getByGuestToken(req.data.referenceNo, req.data['x-booking-token'])));
  },

  async lookup(req, res) {
    // A trip reference gets a new trip link; otherwise a single reservation's link.
    if (!(await trips.requestLink(req.data.referenceNo, req.data.email))) await svc.requestGuestLink(req.data.referenceNo, req.data.email);
    ok(res, null, { message: LOOKUP_MESSAGE });
  },
};
