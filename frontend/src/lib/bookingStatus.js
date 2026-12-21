import { addDaysYmd, todayYmd } from './dates'

export const BOOKING_STATUS = {
  PENDING: { label: 'Pending review', tone: 'amber', help: 'We received your reservation and will confirm it soon. Your spot is saved while we review it.' },
  CONFIRMED: { label: 'Confirmed', tone: 'sea', help: 'Your reservation is confirmed. Please settle any balance directly with us before the tour.' },
  REJECTED: { label: 'Not accepted', tone: 'red', help: 'We could not accept this reservation.' },
  CANCELLED: { label: 'Cancelled', tone: 'slate', help: 'This reservation was cancelled.' },
  COMPLETED: { label: 'Completed', tone: 'brand', help: 'Thank you for travelling with us!' },
}

export const PAYMENT_STATUS = {
  UNPAID: { label: 'Unpaid', tone: 'slate' },
  PARTIALLY_PAID: { label: 'Partially paid', tone: 'amber' },
  PAID: { label: 'Paid', tone: 'sea' },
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
