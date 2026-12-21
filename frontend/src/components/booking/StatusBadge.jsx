import { ACCEPTED_STATUS, BOOKING_STATUS, PAYMENT_STATUS } from '../../lib/bookingStatus'

const TONES = {
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  sea: 'bg-sea-50 text-sea-800 ring-sea-200',
  red: 'bg-rose-50 text-rose-800 ring-rose-200',
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  brand: 'bg-brand-50 text-brand-800 ring-brand-200',
}
const DOTS = { amber: 'bg-amber-500', sea: 'bg-sea-500', red: 'bg-rose-500', slate: 'bg-slate-400', brand: 'bg-brand-500' }

export default function StatusBadge({ status, kind = 'booking', className = '' }) {
  const info = (kind === 'payment' ? PAYMENT_STATUS : { ...BOOKING_STATUS, ACCEPTED: ACCEPTED_STATUS })[status] ?? { label: status, tone: 'slate' }
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[info.tone]} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[info.tone]}`} aria-hidden />
      {info.label}
    </span>
  )
}
