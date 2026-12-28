import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { AlertTriangle, Ban, Check, CheckCheck, Flag, Mail, Phone, Plus, Printer, X as XIcon } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useToast } from '../../context/toast'
import { PaymentDialog } from '../../components/admin/PaymentDialogs'
import { AdminHeader, Btn, Modal, Panel } from '../../components/admin/ui'
import StatusBadge from '../../components/booking/StatusBadge'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import AdminNotFound from './AdminNotFound'
import { PAYMENT_METHOD, statusKey } from '../../lib/bookingStatus'
import { formatDate, formatTime, peso } from '../../lib/format'
import { bookingTypeLabel } from '../../lib/tourType'
import { todayYmd } from '../../lib/dates'
import { applyServerErrors } from '../../lib/formErrors'

/** Actions on the whole reservation. Each applies to the tours that can take it (the API decides). */
const ACTIONS = {
  ACCEPTED: { label: 'Accept all', icon: Check, variant: 'primary', help: 'The dates work. The traveler gets one email asking for the 50% deposit of every tour, with how to pay. Confirm once the deposit is recorded.', remarks: 'Note to the traveler', requireRemarks: false },
  CONFIRMED: { label: 'Confirm all', icon: CheckCheck, variant: 'primary', help: 'Every pending tour whose 50% deposit is recorded is confirmed. The traveler gets one email; the rest is paid in person on the tour day.', remarks: 'Note to the traveler', requireRemarks: false },
  REJECTED: { label: 'Reject', icon: XIcon, variant: 'danger', help: 'Every pending tour is rejected and the traveler is emailed the reason.', remarks: 'Reason (sent to the traveler)', requireRemarks: true },
  CANCELLED: { label: 'Cancel all', icon: Ban, variant: 'danger', help: 'Every pending or confirmed tour is cancelled and the traveler is emailed. Record refunds on each tour.', remarks: 'Reason (sent to the traveler)', requireRemarks: false },
  COMPLETED: { label: 'Mark completed', icon: Flag, variant: 'primary', help: 'Confirmed tours whose date has come are marked completed. The traveler can then leave a review. Confirmed tours are also marked completed by themselves the day after the tour.', remarks: 'Remarks', requireRemarks: false },
}

/** Which whole-reservation actions make sense now (mirrors the API's rules per tour). */
function availableActions(bookings, today) {
  const has = (fn) => bookings.some(fn)
  return [
    has((b) => b.status === 'PENDING' && !b.acceptedAt) && 'ACCEPTED',
    has((b) => b.status === 'PENDING' && b.travelDate >= today) && 'CONFIRMED',
    has((b) => b.status === 'PENDING') && 'REJECTED',
    has((b) => b.status === 'CONFIRMED' && b.travelDate <= today) && 'COMPLETED',
    has((b) => ['PENDING', 'CONFIRMED'].includes(b.status)) && 'CANCELLED',
  ].filter(Boolean)
}

function TripStatusDialog({ trip, to, onClose, onDone }) {
  const a = ACTIONS[to]
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { remarks: '' } })
  const onSubmit = async ({ remarks }) => {
    try {
      const res = await api.patch(`/admin/trips/${trip.id}/status`, { status: to, ...(remarks.trim() && { remarks: remarks.trim() }) })
      onDone(res.data.data, res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['remarks'])
    }
  }
  return (
    <Modal
      title={`${a.label}: ${trip.referenceNo}`}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Back
          </Btn>
          <Btn variant={a.variant === 'danger' ? 'dangerSolid' : a.variant} type="submit" form="trip-status-form" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : a.label}
          </Btn>
        </>
      }
    >
      <form id="trip-status-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">{a.help}</p>
        <FormAlert>{formState.errors.root?.message}</FormAlert>
        <Field label={a.remarks} htmlFor="trip-remarks" optional={!a.requireRemarks} error={formState.errors.remarks?.message}>
          <textarea id="trip-remarks" rows={3} className={inputCls(formState.errors.remarks)} {...register('remarks', { maxLength: { value: 500, message: 'Use 500 characters or fewer' }, validate: (v) => !a.requireRemarks || v.trim().length > 0 || 'Please give a reason' })} />
        </Field>
      </form>
    </Modal>
  )
}

const stamp = (d) => new Date(d).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })

export default function TripDetailPage() {
  const { id } = useParams()
  const { data: loaded, loading, error, reload } = useApi(`/admin/trips/${encodeURIComponent(id)}`)
  const [override, setOverride] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [paying, setPaying] = useState(false)
  const { notify } = useToast()
  const t = override?.id === loaded?.id && override ? override : loaded
  usePageTitle(t ? `Reservation ${t.referenceNo}` : 'Reservation')

  if (loading) return <Loading className="min-h-[50vh]" />
  if (error?.status === 404 || error?.status === 422) return <AdminNotFound what="reservation" />
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!t) return null

  const actions = availableActions(t.bookings, todayYmd())
  const needs = t.bookings.filter((b) => b.paymentClaim || b.cancelRequest)
  const payments = t.bookings.flatMap((b) => (b.payments ?? []).map((p) => ({ ...p, line: b.referenceNo })))
  const done = (updated, message) => {
    setDialog(null)
    setPaying(false)
    setOverride(updated)
    notify(message || 'Reservation updated')
  }

  return (
    <>
      <AdminHeader
        back={{ to: '/admin/reservations', label: 'All reservations' }}
        title={<span className="font-mono">{t.referenceNo}</span>}
        subtitle={`${t.bookings.length} tours reserved together · booked ${stamp(t.createdAt)}`}
        actions={
          <>
            {actions.map((to) => {
              const a = ACTIONS[to]
              // Confirming needs a tour with its 50% deposit recorded.
              const blocked = to === 'CONFIRMED' && !t.bookings.some((b) => b.status === 'PENDING' && Number(b.depositDue) <= 0)
              return (
                <Btn key={to} variant={a.variant} onClick={() => setDialog(to)} disabled={blocked} title={blocked ? `Record the 50% deposit first (${peso(t.depositDue)})` : undefined}>
                  <a.icon size={16} aria-hidden /> {a.label}
                </Btn>
              )
            })}
            <a href={`${api.defaults.baseURL ?? '/api'}/admin/trips/${t.id}/print`} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-brand-700 transition hover:border-brand-400 hover:bg-brand-50">
              <Printer size={16} aria-hidden /> Print slip
            </a>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2 sm:mb-6">
        <StatusBadge status={t.status === 'PENDING' && t.accepted ? 'ACCEPTED' : t.status} />
        <StatusBadge status={t.paymentStatus} kind="payment" />
        {t.bookings.some((b) => b.status === 'PENDING') && Number(t.depositDue) > 0 && (
          <span className="text-sm text-slate-600" data-testid="deposit-hint">
            50% deposit still to record: <strong>{peso(t.depositDue)}</strong>. Tours are confirmed once their deposit is in.
          </span>
        )}
      </div>

      {needs.length > 0 && (
        <div className="mb-6 space-y-2 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200" role="status">
          {needs.map((b) => (
            <p key={b.id} className="flex items-start gap-2">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                {b.tourPackage?.title}: {b.paymentClaim ? 'the traveler says they paid' : 'the traveler asks to cancel'}.{' '}
                <Link to={`/admin/reservations/${b.id}`} className="font-semibold underline">
                  Open {b.referenceNo}
                </Link>
              </span>
            </p>
          ))}
        </div>
      )}

      {/* One column, top to bottom: the tours, payment, then who booked. */}
      <div className="space-y-4 sm:space-y-6">
          <Panel title={`Tours (${t.bookings.length})`} padded={false}>
            <ul className="divide-y divide-slate-100">
              {t.bookings.map((b) => (
                <li key={b.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
                  <div className="min-w-0">
                    <Link to={`/admin/reservations/${b.id}`} className="font-display font-bold text-brand-700 hover:underline">
                      {b.tourPackage?.title}
                    </Link>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {formatDate(b.travelDate)}
                      {(b.pickupTime || b.schedule?.departureTime) && ` · ${b.pickupTime ? 'pick-up' : 'departs'} ${formatTime(b.pickupTime ?? b.schedule.departureTime)}`} · {b.perVehicle ? `${b.numTravelers} ${b.vehicleName ? 'traveler' : 'passenger'}(s) · whole ${b.vehicleName ? 'vehicle' : 'van'} ${peso(b.unitPrice)}` : `${b.numTravelers} traveler(s) × ${peso(b.unitPrice)}`} · {bookingTypeLabel(b)}
                    </p>
                    {b.meetingPlace && <p className="text-sm text-slate-500">Pick-up location: {b.meetingPlace}</p>}
                    <p className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-500">{b.referenceNo}</span>
                      <StatusBadge status={statusKey(b)} />
                      <StatusBadge status={b.paymentStatus} kind="payment" />
                    </p>
                  </div>
                  {/* On phones the amounts sit under the details, left-aligned; on computers to the right. */}
                  <div className="w-full text-sm sm:w-auto sm:text-right">
                    <p className="font-semibold tabular-nums text-slate-800">{peso(b.totalAmount)}</p>
                    {Number(b.balance) > 0 && !['REJECTED', 'CANCELLED'].includes(b.status) && <p className="tabular-nums text-rose-700">Balance {peso(b.balance)}</p>}
                    <Link to={`/admin/reservations/${b.id}`} className="mt-1 inline-block text-xs font-semibold text-sea-700 max-sm:py-2 hover:underline">
                      Open this tour
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
          <p className="text-xs text-slate-500">Open a tour to change only that tour: its pick-up time and location, a refund, or cancelling just that tour.</p>

          <Panel title="Payment">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Total</dt>
                <dd className="font-medium tabular-nums">{peso(t.totalAmount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">50% deposit</dt>
                <dd className="font-medium tabular-nums">{peso(t.depositAmount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Paid</dt>
                <dd className="font-medium tabular-nums text-emerald-700">{peso(t.amountPaid)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <dt className="font-semibold">Balance</dt>
                <dd className="font-display text-xl font-bold tabular-nums text-brand-700" data-testid="trip-balance">
                  {peso(t.balance)}
                </dd>
              </div>
            </dl>
            {payments.length > 0 ? (
              <ul className="mt-4 divide-y divide-slate-100 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className={`flex justify-between gap-2 py-2 ${p.isVoided ? 'text-slate-400 line-through' : ''}`}>
                    <span>
                      {formatDate(p.paymentDate)} · {PAYMENT_METHOD[p.method] ?? p.method}
                      {p.type === 'REFUND' && ' (refund)'}
                      <span className="block font-mono text-xs text-slate-500">{p.line}</span>
                    </span>
                    <span className="font-medium tabular-nums">
                      {p.type === 'REFUND' ? '−' : ''}
                      {peso(p.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No payments recorded yet.</p>
            )}
            {Number(t.balance) > 0 && (
              <Btn size="sm" className="mt-4" onClick={() => setPaying(true)}>
                <Plus size={14} aria-hidden /> Record payment
              </Btn>
            )}
            <p className="mt-3 text-xs text-slate-500">One payment is shared over the tours, earliest date first. Refunds and voids are done on each tour.</p>
          </Panel>

          <Panel title="Booked by">
            {t.personalDataErasedAt ? (
              <p className="text-sm text-slate-600">Personal details erased on {stamp(t.personalDataErasedAt)}.</p>
            ) : (
              <>
                <p className="font-medium text-slate-800">{t.contactName}</p>
                <a href={`mailto:${t.contactEmail}?subject=${encodeURIComponent(`Your reservation ${t.referenceNo}`)}`} className="mt-1 flex items-center gap-2 text-sm text-sea-700 hover:underline max-sm:mt-0 max-sm:py-2">
                  <Mail size={14} aria-hidden /> {t.contactEmail}
                </a>
                <a href={`tel:${t.contactPhone.replace(/[^\d+]/g, '')}`} className="mt-1 flex items-center gap-2 text-sm text-sea-700 hover:underline max-sm:mt-0 max-sm:py-2">
                  <Phone size={14} aria-hidden /> {t.contactPhone}
                </a>
                <Link to={`/admin/customers/detail?email=${encodeURIComponent(t.contactEmail)}`} className="mt-3 inline-block text-sm font-semibold text-sea-700 hover:underline">
                  All reservations from this email
                </Link>
              </>
            )}
            {t.bookings[0]?.specialRequests && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">Special requests: {t.bookings[0].specialRequests}</p>}
          </Panel>
      </div>

      {paying && (
        <PaymentDialog
          booking={{ referenceNo: t.referenceNo, totalAmount: t.balance, amountPaid: '0', depositDue: t.depositDue }}
          endpoint={`/admin/trips/${t.id}/payments`}
          onClose={() => setPaying(false)}
          onDone={done}
        />
      )}
      {dialog && <TripStatusDialog trip={t} to={dialog} onClose={() => setDialog(null)} onDone={done} />}
    </>
  )
}
