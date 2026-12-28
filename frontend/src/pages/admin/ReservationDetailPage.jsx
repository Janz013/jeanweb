import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { CalendarDays, Check, CheckCheck, Copy, Flag, Handshake, Mail, MapPin, Pencil, Phone, Plus, Printer, Undo2, Users, X as XIcon, Ban } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useToast } from '../../context/toast'
import { useAuth } from '../../context/auth'
import { PaymentDialog, VoidDialog } from '../../components/admin/PaymentDialogs'
import { AdminHeader, Badge, Btn, Modal, Panel } from '../../components/admin/ui'
import StatusBadge from '../../components/booking/StatusBadge'
import MeetingPlace from '../../components/booking/MeetingPlace'
import { CancelRequestBanner, PaymentClaimBanner, PickupTime } from '../../components/admin/BookingFollowups'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import AdminNotFound from './AdminNotFound'
import { GUEST_TYPES, PAYMENT_METHOD, historyLabel, statusKey } from '../../lib/bookingStatus'
import { formatDate, formatLongDate, formatTime, peso } from '../../lib/format'
import { bookingTypeLabel } from '../../lib/tourType'
import { todayYmd } from '../../lib/dates'
import { applyServerErrors } from '../../lib/formErrors'

/** What staff can do next from each status (mirrors the API's rules; the API decides). */
const ACTIONS = {
  ACCEPTED: { label: 'Accept', icon: Check, variant: 'primary', help: 'The date works. The traveler is emailed to pay the 50% deposit, with how to pay. Confirm the reservation once the deposit is recorded.', remarks: 'Note to the traveler', requireRemarks: false },
  CONFIRMED: { label: 'Confirm', icon: CheckCheck, variant: 'primary', help: 'The 50% deposit is recorded. The traveler is emailed that the reservation is confirmed and that the rest is paid in person on the tour day.', remarks: 'Note to the traveler', requireRemarks: false },
  REJECTED: { label: 'Reject', icon: XIcon, variant: 'danger', help: 'The seats are released and the traveler is emailed the reason.', remarks: 'Reason (sent to the traveler)', requireRemarks: true },
  CANCELLED: { label: 'Cancel reservation', icon: Ban, variant: 'danger', help: 'The seats are released and the traveler is emailed. Record any refund on the payments panel.', remarks: 'Reason (sent to the traveler)', requireRemarks: false },
  COMPLETED: { label: 'Mark completed', icon: Flag, variant: 'primary', help: 'Use after the tour has taken place. The traveler can then leave a review. Confirmed reservations are also marked completed by themselves the day after the tour.', remarks: 'Remarks', requireRemarks: false },
}
const NEXT = { PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED'], CONFIRMED: ['COMPLETED', 'CANCELLED'] }

/** A partner agency's guest is emailed only when the tour is completed (to invite a review). */
const PARTNER_HELP = {
  CANCELLED: { help: 'The guest is taken off the departure list. No email is sent: let the agency know.', remarks: 'Reason (for staff)' },
  COMPLETED: { help: 'Use after the tour has taken place. If you entered the guest’s email, they are emailed a link to leave a review. Otherwise copy the review link on this page and send it by chat.' },
}

function StatusDialog({ booking, to, onClose, onDone }) {
  const a = { ...ACTIONS[to], ...(booking.partnerAgency && PARTNER_HELP[to]) }
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { remarks: '' } })
  const onSubmit = async ({ remarks }) => {
    try {
      const res = await api.patch(`/admin/bookings/${booking.id}/status`, { status: to, ...(remarks.trim() && { remarks: remarks.trim() }) })
      onDone(res.data.data, res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['remarks'])
    }
  }
  return (
    <Modal
      title={`${a.label}: ${booking.referenceNo}`}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Back
          </Btn>
          <Btn variant={a.variant === 'danger' ? 'dangerSolid' : a.variant} type="submit" form="status-form" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : a.label}
          </Btn>
        </>
      }
    >
      <form id="status-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">{a.help}</p>
        <FormAlert>{formState.errors.root?.message}</FormAlert>
        <Field label={a.remarks} htmlFor="remarks" optional={!a.requireRemarks} error={formState.errors.remarks?.message}>
          <textarea id="remarks" rows={3} className={inputCls(formState.errors.remarks)} {...register('remarks', { maxLength: { value: 500, message: 'Use 500 characters or fewer' }, validate: (v) => !a.requireRemarks || v.trim().length > 0 || 'Please give a reason' })} />
        </Field>
      </form>
    </Modal>
  )
}

/** After the tour: a private link to the review form, to send by WhatsApp or Messenger. */
function ReviewLinkPanel({ booking }) {
  const { notify } = useToast()
  const [url, setUrl] = useState(null)
  const [busy, setBusy] = useState(false)
  const make = async () => {
    setBusy(true)
    try {
      const res = await api.post(`/admin/bookings/${booking.id}/review-link`)
      setUrl(res.data.data.url)
      try {
        await navigator.clipboard.writeText(res.data.data.url)
        notify('Review link copied. Paste it in a chat with the group.')
      } catch {
        notify('Review link ready. Copy it from the box.')
      }
    } catch (err) {
      notify(err.message || 'Could not make the link', 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title="Review">
      {(booking.reviewCount ?? (booking.hasReview ? 1 : 0)) >= booking.numTravelers ? (
        <p className="text-sm text-slate-600">
          {booking.numTravelers > 1 ? `All ${booking.numTravelers} travelers left a review.` : 'This guest left a review.'}{' '}
          <Link to="/admin/reviews" className="font-semibold text-sea-700 hover:underline">
            Open reviews
          </Link>
        </p>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            Send this link to the group, for example by WhatsApp or Messenger: each of the {booking.numTravelers} traveler{booking.numTravelers === 1 ? '' : 's'} can leave their own review. Reviews show on the website after you approve them.
          </p>
          {booking.reviewCount > 0 && (
            <p className="mt-1 text-sm text-slate-600">
              {booking.reviewCount} of {booking.numTravelers} reviewed so far.{' '}
              <Link to="/admin/reviews" className="font-semibold text-sea-700 hover:underline">
                Open reviews
              </Link>
            </p>
          )}
          <Btn variant="outline" size="sm" className="mt-3" onClick={make} disabled={busy}>
            <Copy size={14} aria-hidden /> {busy ? 'Getting link…' : 'Copy review link'}
          </Btn>
          {url && (
            <>
              <label htmlFor="review-url" className="sr-only">
                Review link
              </label>
              <input id="review-url" readOnly value={url} onFocus={(e) => e.target.select()} className={`${inputCls(false)} mt-3 font-mono text-xs`} />
            </>
          )}
        </>
      )}
    </Panel>
  )
}

function NotesPanel({ booking, onSaved }) {
  const { register, handleSubmit, formState, reset } = useForm({ defaultValues: { adminNotes: booking.adminNotes ?? '' } })
  const { notify } = useToast()
  const onSubmit = async ({ adminNotes }) => {
    try {
      await api.patch(`/admin/bookings/${booking.id}/notes`, { adminNotes: adminNotes.trim() || null })
      reset({ adminNotes })
      onSaved({ adminNotes: adminNotes.trim() || null })
      notify('Notes saved')
    } catch (err) {
      notify(err.message || 'Could not save the notes', 'error')
    }
  }
  return (
    <Panel title="Staff notes">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
        <label htmlFor="adminNotes" className="sr-only">
          Staff notes
        </label>
        <textarea id="adminNotes" rows={4} placeholder="Only staff can see these notes." className={inputCls(false)} {...register('adminNotes', { maxLength: 5000 })} />
        <Btn type="submit" size="sm" disabled={!formState.isDirty || formState.isSubmitting}>
          {formState.isSubmitting ? 'Saving…' : 'Save notes'}
        </Btn>
      </form>
    </Panel>
  )
}

export default function ReservationDetailPage() {
  const { id } = useParams()
  const { data: loaded, loading, error, reload } = useApi(`/admin/bookings/${encodeURIComponent(id)}`)
  const [override, setOverride] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [payDialog, setPayDialog] = useState(null) // { mode: 'PAYMENT'|'REFUND'|'edit'|'void', payment? }
  const { notify } = useToast()
  const { user } = useAuth()
  const b = override?.id === loaded?.id && override ? override : loaded
  usePageTitle(b ? `Reservation ${b.referenceNo}` : 'Reservation')

  if (loading) return <Loading className="min-h-[50vh]" />
  if (error?.status === 404 || error?.status === 422) return <AdminNotFound what="reservation" />
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!b) return null

  const today = todayYmd()
  const actions = [...(b.status === 'PENDING' && !b.acceptedAt ? ['ACCEPTED'] : []), ...(NEXT[b.status] ?? [])].filter((to) => !(to === 'COMPLETED' && b.travelDate > today) && !(to === 'CONFIRMED' && b.travelDate < today))
  // Confirming needs the 50% deposit recorded first.
  const depositDue = Number(b.depositDue ?? 0)
  const waitingDeposit = b.status === 'PENDING' && depositDue > 0
  const completeLater = b.status === 'CONFIRMED' && b.travelDate > today
  const partner = Boolean(b.partnerAgency)
  const canPay = !partner && !['REJECTED', 'CANCELLED'].includes(b.status) && Number(b.balance) > 0
  const canRefund = Number(b.amountPaid) > 0
  const isAdmin = user?.role === 'ADMIN'
  // After a payment change, reload the reservation so totals, status and the list all agree.
  const afterPayment = async (message) => {
    setPayDialog(null)
    notify(message || 'Saved')
    try {
      const res = await api.get(`/admin/bookings/${b.id}`)
      setOverride(res.data.data)
    } catch {
      reload()
    }
  }
  const printUrl = `${api.defaults.baseURL ?? '/api'}/admin/bookings/${b.id}/print`

  return (
    <>
      <AdminHeader
        back={{ to: '/admin/reservations', label: 'All reservations' }}
        title={<span className="font-mono">{b.referenceNo}</span>}
        subtitle={`Booked ${new Date(b.createdAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })}`}
        actions={
          <>
            {actions.map((to) => {
              const a = ACTIONS[to]
              const blocked = to === 'CONFIRMED' && waitingDeposit
              return (
                <Btn key={to} variant={a.variant} onClick={() => setDialog(to)} disabled={blocked} title={blocked ? `Record the 50% deposit first (${peso(depositDue)} more)` : undefined}>
                  <a.icon size={16} aria-hidden /> {a.label}
                </Btn>
              )
            })}
            <a href={printUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-slate-50">
              <Printer size={16} aria-hidden /> Print slip
            </a>
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <StatusBadge status={statusKey(b)} />
        {partner ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
            <Handshake size={13} aria-hidden /> Guest of {b.partnerAgency}
          </span>
        ) : (
          <StatusBadge status={b.paymentStatus} kind="payment" />
        )}
        {waitingDeposit && (
          <span className="text-sm text-slate-600" data-testid="deposit-hint">
            {b.acceptedAt ? 'Waiting for the 50% deposit' : 'Needs a 50% deposit'}: <strong>{peso(depositDue)}</strong> more before it can be confirmed.
          </span>
        )}
        {completeLater && <span className="text-xs text-slate-500">Can be marked completed from {formatDate(b.travelDate)}. If you don't, it is marked completed by itself the day after the tour.</span>}
        {b.cancellationReason && <span className="text-sm text-slate-600">Reason: {b.cancellationReason}</span>}
        {b.trip && (
          <Link to={`/admin/trips/${b.trip.id}`} className="text-sm font-semibold text-sea-700 hover:underline">
            One tour of reservation {b.trip.referenceNo} ({b.trip.tours} tours): open the whole reservation
          </Link>
        )}
      </div>

      {(b.paymentClaim || b.cancelRequest) && (
        <div className="mb-6 space-y-3">
          <PaymentClaimBanner
            booking={b}
            onChanged={setOverride}
            onRecord={() => setPayDialog({ mode: 'PAYMENT', prefill: { ...(b.paymentClaim.amount && { amount: b.paymentClaim.amount }), transactionReference: b.paymentClaim.reference, notes: b.paymentClaim.note ?? '' } })}
          />
          <CancelRequestBanner booking={b} onChanged={setOverride} />
        </div>
      )}

      {/* One column, top to bottom: the trip, who travels, review, payment, contact, notes, history. */}
      <div className="space-y-6">
          <Panel title="Trip">
            <p className="font-display text-lg font-bold text-brand-700">{b.tourPackage?.title}</p>
            <ul className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
              <li className="flex items-center gap-2">
                <CalendarDays size={16} className="text-sea-600" aria-hidden /> {formatLongDate(b.travelDate)}
                {b.schedule?.departureTime && ` · departs ${formatTime(b.schedule.departureTime)}`}
              </li>
              <li className="flex items-start gap-2">
                <Users size={16} className="mt-0.5 shrink-0 text-sea-600" aria-hidden />
                <span className="min-w-0">
                  {partner ? `${b.numTravelers} ${b.tourPackage?.kind === 'VAN' ? 'passenger' : 'traveler'}(s)` : b.perVehicle ? `${b.numTravelers} ${b.vehicleName ? 'traveler' : 'passenger'}(s) · whole ${b.vehicleName ? 'vehicle' : 'van'} ${peso(b.unitPrice)}` : `${b.numTravelers} traveler(s) × ${peso(b.unitPrice)}`} · <strong className="font-semibold">{bookingTypeLabel(b, { long: true })}</strong>
                </span>
              </li>
              {b.tourPackage?.meetingPoint && (
                <li className="flex items-center gap-2 sm:col-span-2">
                  <MapPin size={16} className="text-sea-600" aria-hidden /> {b.tourPackage.meetingPoint}
                </li>
              )}
            </ul>
            <div className="mt-3 space-y-2">
              <PickupTime key={`pt-${b.pickupTime ?? ''}`} booking={b} onChanged={setOverride} />
              <MeetingPlace
                key={b.meetingPlace ?? ''}
                idPrefix="admin-mp"
                value={b.meetingPlace}
                editable={!['REJECTED', 'CANCELLED', 'COMPLETED'].includes(b.status)}
                tourMeetingPoint={b.tourPackage?.meetingPoint}
                onSave={async (meetingPlace) => {
                  const res = await api.patch(`/admin/bookings/${b.id}/meeting-place`, { meetingPlace })
                  setOverride(res.data.data)
                  notify('Pick-up location saved')
                }}
              />
            </div>
            {b.schedule && (
              <Link to={`/admin/reservations?scheduleId=${b.schedule.id}`} className="mt-3 inline-block text-sm font-semibold text-sea-700 hover:underline">
                Other reservations on this departure
              </Link>
            )}
            {b.specialRequests && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">Special requests: {b.specialRequests}</p>}
          </Panel>

          {(b.travelers?.length ?? 0) < b.numTravelers ? (
            <Panel title="Lead traveler">
              <p className="font-medium text-slate-800">
                {b.travelers?.find((t) => t.isLead)?.fullName ?? b.contactName} <Badge tone="brand">Lead</Badge>
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Travelling with a group of {b.numTravelers}. Only the lead traveler's details are collected when booking; contact details are under “Booked by”.
              </p>
            </Panel>
          ) : (
            <Panel title={`Travelers (${b.travelers?.length ?? 0})`} padded={false}>
              <div className="max-h-[max(22rem,calc(100dvh-15rem))] overflow-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-white text-xs text-brand-700 shadow-[inset_0_-2px_0_var(--color-brand-200)]">
                    <tr>
                      {['#', 'Full name', 'Type', 'Birth date', 'Sex', 'Nationality'].map((h) => (
                        <th key={h} scope="col" className="px-4 py-2 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {b.travelers?.map((t, i) => (
                      <tr key={t.id}>
                        <td className="px-4 py-2 text-slate-500">{i + 1}</td>
                        <td className="px-4 py-2 font-medium text-slate-800">
                          {t.fullName} {t.isLead && <Badge tone="brand">Lead</Badge>}
                        </td>
                        <td className="px-4 py-2">{GUEST_TYPES.find((g) => g.value === t.guestType)?.label ?? t.guestType}</td>
                        <td className="px-4 py-2">{t.birthDate ? formatDate(t.birthDate) : '—'}</td>
                        <td className="px-4 py-2">{t.gender || '—'}</td>
                        <td className="px-4 py-2">{t.nationality || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {b.status === 'COMPLETED' && !b.personalDataErasedAt && <ReviewLinkPanel booking={b} />}
          {partner ? (
            <Panel title="Partner agency">
              <p className="flex items-center gap-2 font-medium text-slate-800">
                <Handshake size={16} className="text-sea-600" aria-hidden /> {b.partnerAgency}
              </p>
              <p className="mt-2 text-sm text-slate-600">A guest from another agency, added by staff. Amounts and payments are settled with the agency and not tracked here. The guest gets no emails except the one inviting a review after the tour.</p>
            </Panel>
          ) : (
          <Panel title="Payment">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Total</dt>
                <dd className="font-medium tabular-nums">{peso(b.totalAmount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">50% deposit</dt>
                <dd className="font-medium tabular-nums">{peso(b.depositAmount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Paid</dt>
                <dd className="font-medium tabular-nums text-sea-700">{peso(b.amountPaid)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <dt className="font-semibold">Balance</dt>
                <dd className="font-display text-xl font-bold tabular-nums text-brand-700">{peso(b.balance)}</dd>
              </div>
              {Number(b.balance) > 0 && depositDue === 0 && b.status === 'CONFIRMED' && <p className="text-xs text-slate-500">Collected in person on the tour day.</p>}
            </dl>
            {b.payments?.length > 0 ? (
              <ul className="mt-4 divide-y divide-slate-100 text-sm">
                {b.payments.map((p) => (
                  <li key={p.id} className="py-2">
                    <div className={`flex justify-between gap-2 ${p.isVoided ? 'text-slate-400 line-through' : ''}`}>
                      <span>
                        {formatDate(p.paymentDate)} · {PAYMENT_METHOD[p.method] ?? p.method}
                        {p.type === 'REFUND' && ' (refund)'}
                      </span>
                      <span className={`font-medium tabular-nums ${p.type === 'REFUND' && !p.isVoided ? 'text-rose-700' : ''}`}>
                        {p.type === 'REFUND' ? '−' : ''}
                        {peso(p.amount)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {p.transactionReference && `Ref ${p.transactionReference} · `}by {p.recordedBy?.name ?? 'staff'}
                      {p.updatedBy && !p.isVoided && ` · edited by ${p.updatedBy.name}`}
                    </p>
                    {p.notes && <p className="text-xs text-slate-500">{p.notes}</p>}
                    {p.isVoided ? (
                      <p className="text-xs text-rose-700">
                        Voided{p.voidedBy ? ` by ${p.voidedBy.name}` : ''}: {p.voidReason}
                      </p>
                    ) : (
                      <div className="mt-1 flex gap-3 text-xs font-semibold">
                        <button type="button" onClick={() => setPayDialog({ mode: 'edit', payment: p })} className="inline-flex items-center gap-1 text-sea-700 hover:underline" aria-label={`Edit ${p.type === 'REFUND' ? 'refund' : 'payment'} of ${peso(p.amount)}`}>
                          <Pencil size={12} aria-hidden /> Edit
                        </button>
                        {isAdmin && (
                          <button type="button" onClick={() => setPayDialog({ mode: 'void', payment: p })} className="inline-flex items-center gap-1 text-rose-700 hover:underline" aria-label={`Void ${p.type === 'REFUND' ? 'refund' : 'payment'} of ${peso(p.amount)}`}>
                            <Ban size={12} aria-hidden /> Void
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No payments recorded yet.</p>
            )}
            {(canPay || canRefund) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {canPay && (
                  <Btn size="sm" onClick={() => setPayDialog({ mode: 'PAYMENT' })}>
                    <Plus size={14} aria-hidden /> Record payment
                  </Btn>
                )}
                {canRefund && (
                  <Btn variant="outline" size="sm" onClick={() => setPayDialog({ mode: 'REFUND' })}>
                    <Undo2 size={14} aria-hidden /> Record refund
                  </Btn>
                )}
              </div>
            )}
            <p className="mt-3 text-xs text-slate-500">Money is paid outside the website (cash, GCash, Maya, bank). Record it here once received.{isAdmin ? '' : ' Only an admin can void a wrong entry.'}</p>
          </Panel>
          )}

          <Panel title="Booked by">
            {b.personalDataErasedAt ? (
              <p className="text-sm text-slate-600">Personal details erased on {new Date(b.personalDataErasedAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })} (privacy request or retention period).</p>
            ) : (
              <>
              <p className="font-medium text-slate-800">{b.contactName}</p>
              {b.contactEmail ? (
                <a href={`mailto:${b.contactEmail}?subject=${encodeURIComponent(`Your reservation ${b.referenceNo}`)}`} className="mt-1 flex items-center gap-2 text-sm text-sea-700 hover:underline">
                  <Mail size={14} aria-hidden /> {b.contactEmail}
                </a>
              ) : (
                <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                  <Mail size={14} aria-hidden /> No email given
                </p>
              )}
              {b.contactPhone ? (
                <a href={`tel:${b.contactPhone.replace(/[^\d+]/g, '')}`} className="mt-1 flex items-center gap-2 text-sm text-sea-700 hover:underline">
                  <Phone size={14} aria-hidden /> {b.contactPhone}
                </a>
              ) : (
                <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                  <Phone size={14} aria-hidden /> No phone given
                </p>
              )}
              {b.contactEmail && (
                <Link to={`/admin/customers/detail?email=${encodeURIComponent(b.contactEmail)}`} className="mt-3 inline-block text-sm font-semibold text-sea-700 hover:underline">
                  All reservations from this email
                </Link>
              )}
              </>
            )}
            {b.termsAcceptedAt && <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">Agreed to the Terms of Booking and Privacy Policy on {new Date(b.termsAcceptedAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })}.</p>}
          </Panel>

          <NotesPanel key={b.id} booking={b} onSaved={(patch) => setOverride({ ...b, ...patch })} />

          <Panel title="History">
            <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
              {b.statusHistory?.map((h, i) => (
                <li key={i} className="text-sm">
                  <p className="font-medium text-slate-800">
                    {historyLabel(h)}
                    <span className="font-normal text-slate-500"> · {h.changedBy ? h.changedBy.name : h.toStatus === 'COMPLETED' ? 'automatically' : h.fromStatus ? 'by the traveler' : 'submitted online'}</span>
                  </p>
                  <p className="text-xs text-slate-500">{new Date(h.createdAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })}</p>
                  {h.remarks && <p className="text-slate-600">{h.remarks}</p>}
                </li>
              ))}
            </ol>
          </Panel>
      </div>

      {payDialog?.mode === 'void' ? (
        <VoidDialog payment={payDialog.payment} referenceNo={b.referenceNo} onClose={() => setPayDialog(null)} onDone={(_, message) => afterPayment(message)} />
      ) : payDialog ? (
        <PaymentDialog
          booking={b}
          type={payDialog.mode === 'edit' ? undefined : payDialog.mode}
          payment={payDialog.payment}
          prefill={payDialog.prefill}
          onClose={() => setPayDialog(null)}
          onDone={(_, message) => afterPayment(message)}
        />
      ) : null}
      {dialog && (
        <StatusDialog
          booking={b}
          to={dialog}
          onClose={() => setDialog(null)}
          onDone={(updated, message) => {
            setDialog(null)
            setOverride(updated)
            notify(message || 'Reservation updated')
          }}
        />
      )}
    </>
  )
}
