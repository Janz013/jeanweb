import { ShieldAlert } from 'lucide-react'
import { useSettings } from '../../context/settings'
import PolicyText from './PolicyText'

/** Refund / cancellation policy from Website Settings, plus the tour's online-cancellation cutoff. */
export default function CancellationPolicy({ cutoffDays, className = '' }) {
  const { settings } = useSettings()
  const p = settings?.cancellation_policy
  return (
    <div className={`rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200 ${className}`}>
      <p className="flex items-center gap-2 font-semibold">
        <ShieldAlert size={16} aria-hidden /> Cancellation and refund policy
      </p>
      <div className="mt-1">
        <PolicyText policy={{ ...p, notes: undefined }} summaryClass="" fallback="All bookings are non-refundable, except in the cases listed below." />
      </div>
      {cutoffDays > 0 && (
        <p className="mt-2">
          You can cancel online while your reservation is pending, or up to {cutoffDays} day{cutoffDays === 1 ? '' : 's'} before the departure once it is confirmed.
        </p>
      )}
      {p?.notes && <p className="mt-2 text-amber-800">{p.notes}</p>}
    </div>
  )
}
