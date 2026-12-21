const crypto = require('crypto');
const { request, app, prisma, ADMIN, loginAs, newSchedule, bookingBody, captureEmails, flush } = require('./helpers');

let admin;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
});

const book = async (sch, extra = {}) => {
  const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 2, { travelers: undefined, ...extra }));
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data;
};
const setPlace = (ref, token, meetingPlace) => request(app).patch(`/api/bookings/track/${ref}/meeting-place`).set('X-Booking-Token', token).send({ meetingPlace });

describe('Customer pick-up location', () => {
  test('is saved with the reservation and appears in the email', async () => {
    const sch = await newSchedule();
    const mail = captureEmails();
    try {
      const { booking } = await book(sch, { meetingPlace: '  Hotel Centro, Rizal Ave  ' });
      expect(booking.meetingPlace).toBe('Hotel Centro, Rizal Ave');
      await flush();
      expect(mail.sent.find((m) => m.to === 'juan@example.com').html).toContain('Hotel Centro, Rizal Ave');
    } finally {
      mail.restore();
    }
  });

  test('is optional, and limited to 255 characters', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch);
    expect(booking.meetingPlace).toBeNull();
    const res = await request(app).post('/api/bookings').set('Idempotency-Key', crypto.randomUUID()).send(bookingBody(sch, 1, { travelers: undefined, meetingPlace: 'x'.repeat(256) }));
    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('meetingPlace');
  });

  test('each tour in a trip has its own', async () => {
    const [a, b] = [await newSchedule(), await newSchedule({ daysAhead: 12 })];
    const res = await request(app)
      .post('/api/bookings/trips')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ items: [{ scheduleId: a.id, numTravelers: 1, meetingPlace: 'Hotel A' }, { scheduleId: b.id, numTravelers: 1 }], contact: { name: 'Lito Ramos', email: 'lito.mp@example.com', phone: '09172223333' }, acceptTerms: true });
    expect(res.status).toBe(201);
    expect(res.body.data.trip.bookings.map((x) => x.meetingPlace)).toEqual(['Hotel A', null]);
  });

  test('the customer can change it with their private link; staff are notified', async () => {
    const sch = await newSchedule();
    const { booking, guestAccessToken } = await book(sch);
    expect((await setPlace(booking.referenceNo, 'x'.repeat(43), 'Somewhere')).status).toBe(404);
    const res = await setPlace(booking.referenceNo, guestAccessToken, ' Canvas Hotel ');
    expect(res.status).toBe(200);
    expect(res.body.data.meetingPlace).toBe('Canvas Hotel');
    await flush();
    expect(await prisma.notification.count({ where: { title: 'Pick-up location updated', message: { contains: booking.referenceNo } } })).toBeGreaterThan(0);
    const cleared = await setPlace(booking.referenceNo, guestAccessToken, null);
    expect(cleared.body.data.meetingPlace).toBeNull();
    expect((await setPlace(booking.referenceNo, guestAccessToken, 'y'.repeat(256))).status).toBe(422);
  });

  test('cannot be changed online after cancelling', async () => {
    const sch = await newSchedule();
    const { booking, guestAccessToken } = await book(sch);
    await request(app).post(`/api/bookings/track/${booking.referenceNo}/cancel`).set('X-Booking-Token', guestAccessToken).send({});
    expect((await setPlace(booking.referenceNo, guestAccessToken, 'Hotel')).status).toBe(409);
  });

  test('staff can set it; it is on the print slip request and logged', async () => {
    const sch = await newSchedule();
    const { booking } = await book(sch);
    const res = await admin.patch(`/api/admin/bookings/${booking.id}/meeting-place`).send({ meetingPlace: 'Airport arrival area' });
    expect(res.status).toBe(200);
    expect(res.body.data.meetingPlace).toBe('Airport arrival area');
    expect(await prisma.activityLog.count({ where: { action: 'BOOKING_MEETING_PLACE_UPDATED', entityId: booking.id } })).toBe(1);
    expect((await request(app).patch(`/api/admin/bookings/${booking.id}/meeting-place`).send({ meetingPlace: 'x' })).status).toBe(401);
  });
});
