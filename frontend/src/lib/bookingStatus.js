import { addDaysYmd, todayYmd } from './dates'

export const BOOKING_STATUS = {
  PENDING: { label: 'Pending review', tone: 'amber', help: 'We received your reservation and are checking your date. Once we accept it, you pay a 50% deposit to confirm it. Your spot is saved meanwhile.' },
  CONFIRMED: { label: 'Confirmed', tone: 'green', help: 'Your reservation is confirmed. The rest of the price is paid in person on the tour day.' },
  REJECTED: { label: 'Not accepted', tone: 'red', help: 'We could not accept this reservation.' },
  CANCELLED: { label: 'Cancelled', tone: 'slate', help: 'This reservation was cancelled.' },
  COMPLETED: { label: 'Completed', tone: 'brand', help: 'Thank you for travelling with us!' },
}

/** A PENDING reservation that staff accepted: waiting for the 50% deposit. Not a status of its own. */
export const ACCEPTED_STATUS = {
  label: 'Accepted: deposit due',
  tone: 'amber',
  help: 'Good news: your date is available. Pay the 50% deposit to confirm your reservation. The rest is paid in person on the tour day.',
}

/** The badge key for a reservation: ACCEPTED while an accepted one waits for its deposit. */
export const statusKey = (b) => (b.status === 'PENDING' && b.acceptedAt ? 'ACCEPTED' : b.status)
export const statusInfo = (b) => (statusKey(b) === 'ACCEPTED' ? ACCEPTED_STATUS : BOOKING_STATUS[b.status])

/** A history line: "Accepted" is recorded as PENDING → PENDING. */
export const historyLabel = (h) => (h.fromStatus === 'PENDING' && h.toStatus === 'PENDING' ? 'Accepted' : BOOKING_STATUS[h.toStatus]?.label ?? h.toStatus)

export const PAYMENT_STATUS = {
  UNPAID: { label: 'Unpaid', tone: 'slate' },
  PARTIALLY_PAID: { label: 'Partially paid', tone: 'amber' },
  PAID: { label: 'Paid', tone: 'green' },
  REFUNDED: { label: 'Refunded', tone: 'brand' },
}

export const PAYMENT_METHOD = { CASH: 'Cash', GCASH: 'GCash', MAYA: 'Maya', BANK_TRANSFER: 'Bank transfer', WISE: 'Wise', OTHER: 'Other' }

export const GUEST_TYPES = [
  { value: 'ADULT', label: 'Adult' },
  { value: 'CHILD', label: 'Child' },
  { value: 'INFANT', label: 'Infant' },
]

/**
 * Mirrors the API's cancellation rule so we can explain it up front (the server still decides).
 * PENDING: until the day before travel. CONFIRMED: until `cutoffDays` before travel.
 */
export function cancellationInfo(booking, today = todayYmd()) {
  if (!['PENDING', 'CONFIRMED'].includes(booking.status)) return { allowed: false, reason: null }
  if (booking.travelDate <= today) return { allowed: false, reason: 'This reservation can no longer be cancelled online. Please contact us.' }
  const cutoff = booking.tourPackage?.cancellationCutoffDays ?? 0
  if (booking.status === 'CONFIRMED' && cutoff > 0) {
    const lastDay = addDaysYmd(booking.travelDate, -cutoff)
    if (today > lastDay) {
      return { allowed: false, reason: `Confirmed reservations can only be cancelled online up to ${cutoff} day${cutoff === 1 ? '' : 's'} before the tour. Please contact us.` }
    }
  }
  return { allowed: true, reason: null }
}
