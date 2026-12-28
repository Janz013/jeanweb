import { ACCEPTED_STATUS, BOOKING_STATUS, PAYMENT_STATUS } from '../../lib/bookingStatus'

const TONES = {
  amber: 'bg-amber-100 text-amber-900',
  green: 'bg-emerald-100 text-emerald-900',
  red: 'bg-rose-100 text-rose-900',
  slate: 'bg-slate-200/70 text-slate-700',
  brand: 'bg-brand-100 text-brand-800',
}

export default function StatusBadge({ status, kind = 'booking', className = '' }) {
  const info = (kind === 'payment' ? PAYMENT_STATUS : { ...BOOKING_STATUS, ACCEPTED: ACCEPTED_STATUS })[status] ?? { label: status, tone: 'slate' }
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${TONES[info.tone]} ${className}`}>
      {info.label}
    </span>
  )
}
