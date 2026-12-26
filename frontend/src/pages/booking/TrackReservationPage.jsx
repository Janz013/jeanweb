import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { CalendarDays, CheckCircle2, Copy, Mail, MapPin, Star, Users } from 'lucide-react'
import api from '../../lib/api'
import Container from '../../components/ui/Container'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, PageSkeleton } from '../../components/ui/States'
import StatusBadge from '../../components/booking/StatusBadge'
import PaymentInstructions from '../../components/booking/PaymentInstructions'
import CancellationPolicy from '../../components/booking/CancellationPolicy'
import LookupForm from '../../components/booking/LookupForm'
import MeetingPlace from '../../components/booking/MeetingPlace'
import PaymentClaim from '../../components/booking/PaymentClaim'
import { todayYmd } from '../../lib/dates'
import usePageTitle from '../../hooks/usePageTitle'
import { formatDate, formatLongDate, formatTime, peso } from '../../lib/format'
import { packagePath, tourTypeLabel } from '../../lib/tourType'
import { applyServerErrors } from '../../lib/formErrors'
import { GUEST_TYPES, PAYMENT_METHOD, cancellationInfo, historyLabel, statusInfo, statusKey } from '../../lib/bookingStatus'
import { forgetToken, getToken, saveToken } from '../../lib/trackingToken'

function Card({ title, children, className = '' }) {
  return (
    <section className={`rounded-2xl bg-white px-4 py-5 ring-1 ring-slate-200 sm:p-6 ${className}`}>
      {title && <h2 className="mb-3 text-lg font-bold">{title}</h2>}
      {children}
    </section>
  )
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard blocked: the reference is still visible to copy by hand */
    }
  }
  return (
    <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-sea-700 hover:bg-sea-50">
      <Copy size={14} aria-hidden /> {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

function Confirmation({ booking }) {
  return (
    <div className="mb-6 rounded-2xl bg-sea-600 px-4 py-5 text-white shadow-lg sm:mb-8 sm:p-8" role="status">
      <p className="flex items-center gap-2 text-lg font-bold">
        <CheckCircle2 aria-hidden /> Reservation received!
      </p>
      <p className="mt-2 text-sea-50">
        Thank you, {booking.contactName.split(' ')[0]}. Your spot is saved while our team reviews your reservation. We will email you once it is confirmed.
      </p>
      <div className="mt-4 rounded-xl bg-white/10 p-3 sm:mt-5 sm:p-4">
        <p className="text-xs uppercase tracking-wide text-sea-100">Your reference number</p>
        <p className="font-display text-2xl font-bold tracking-wider sm:text-3xl" data-testid="reference-no">
          {booking.referenceNo}
        </p>
      </div>
      <p className="mt-4 flex items-start gap-2 text-sm text-sea-50">
        <Mail size={18} className="shrink-0" aria-hidden /> We sent a private link to {booking.contactEmail}. Use it to come back to this page from any device. Keep it to yourself: anyone with the link can see and cancel this reservation.
      </p>
    </div>
  )
}

function CancelPanel({ booking, token, onChanged }) {
  const [open, setOpen] = useState(false)
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { reason: '' } })
  const info = cancellationInfo(booking)
  if (!['PENDING', 'CONFIRMED'].includes(booking.status)) return null
  // Past the online cutoff: the customer can still ask, and our team decides.
  const canRequest = !info.allowed && booking.travelDate >= todayYmd()

  const onSubmit = async ({ reason }) => {
    try {
      const body = reason.trim() ? { reason: reason.trim() } : {}
      const res = await api.post(`/bookings/track/${booking.referenceNo}/${canRequest ? 'cancel-request' : 'cancel'}`, body, { headers: { 'X-Booking-Token': token } })
      setOpen(false)
      onChanged(res.data.data, canRequest ? 'Your cancellation request was sent. Our team will reply by email.' : 'Your reservation was cancelled.')
    } catch (err) {
      applyServerErrors(err, setError, ['reason'])
    }
  }

  return (
    <Card title="Need to cancel?">
      {booking.cancelRequest ? (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200" role="status">
          You asked to cancel on {new Date(booking.cancelRequest.requestedAt).toLocaleDateString('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' })}. Our team will reply by email.
        </p>
      ) : !info.allowed && !canRequest ? (
        <p className="text-sm text-slate-600">
          {info.reason}{' '}
          <Link to="/contact" className="font-semibold text-sea-700 underline">
            Contact us
          </Link>
        </p>
      ) : canRequest && !open ? (
        <>
          <p className="text-sm text-slate-600">{info.reason} You can still send a cancellation request and our team will decide.</p>
          <button type="button" onClick={() => setOpen(true)} className="mt-4 rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">
            Request cancellation
          </button>
        </>
      ) : !open ? (
        <>
          <p className="text-sm text-slate-600">You can cancel this reservation online. Payments already made are refunded only in the cases in our policy.</p>
          <button type="button" onClick={() => setOpen(true)} className="mt-4 rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">
            Cancel reservation
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <CancellationPolicy cutoffDays={booking.tourPackage?.cancellationCutoffDays} />
          <FormAlert>{formState.errors.root?.message}</FormAlert>
          <Field label="Reason" htmlFor="cancel-reason" optional error={formState.errors.reason?.message}>
            <textarea id="cancel-reason" rows={2} className={inputCls(formState.errors.reason)} {...register('reason', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
          </Field>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={formState.isSubmitting} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60">
              {formState.isSubmitting ? 'Sending…' : canRequest ? 'Send cancellation request' : 'Yes, cancel my reservation'}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">
              Keep my reservation
            </button>
          </div>
        </form>
      )}
    </Card>
  )
}

/** The group's review link, for the lead traveler to share: each traveler can leave their own review. */
function GroupReviewLink({ booking }) {
  const url = `${window.location.origin}/review/${booking.reviewKey}`
  return (
    <div className="mt-5 border-t border-slate-100 pt-4" data-testid="group-review-link">
      <p className="text-sm font-semibold text-slate-800">Travelled with others?</p>
      <p className="mt-1 text-sm text-slate-600">
        Share this link with everyone who joined, for example in your group chat. Each of the {booking.numTravelers} travelers can leave their own review. The link only opens the review form, not your reservation.
      </p>
      <div className="mt-2 flex items-center gap-2">
        <label htmlFor="group-review-url" className="sr-only">
          Review link for your group
        </label>
        <input id="group-review-url" readOnly value={url} onFocus={(e) => e.target.select()} className={`${inputCls(false)} min-w-0 flex-1 font-mono text-xs`} />
        <CopyButton text={url} />
      </div>
    </div>
  )
}

function ReviewPanel({ booking, token, onChanged }) {
  const [thanks, setThanks] = useState(null)
  const { register, handleSubmit, setError, setValue, control, formState } = useForm({ defaultValues: { rating: 0, title: '', comment: '', reviewerName: booking.contactName } })
  const rating = useWatch({ control, name: 'rating' })
  if (booking.status !== 'COMPLETED') return null
  // One review per traveler: the lead can review here, the others from the shared group link.
  const count = booking.reviewCount ?? (booking.hasReview ? 1 : 0)
  const open = count < booking.numTravelers
  const share = booking.reviewKey && booking.numTravelers > 1 && open ? <GroupReviewLink booking={booking} /> : null
  if (thanks) {
    return (
      <Card>
        <p className="text-sea-800" role="status">
          {thanks}
        </p>
        {share}
      </Card>
    )
  }
  if (!open) return null

  const onSubmit = async (v) => {
    try {
      const body = { rating: v.rating, ...(v.title.trim() && { title: v.title.trim() }), ...(v.comment.trim() && { comment: v.comment.trim() }), ...(v.reviewerName.trim() && { reviewerName: v.reviewerName.trim() }) }
      const res = await api.post(`/bookings/track/${booking.referenceNo}/review`, body, { headers: { 'X-Booking-Token': token } })
      setThanks(res.data.message || 'Thank you! Your review will appear once approved.')
      onChanged({ ...booking, hasReview: true, reviewCount: count + 1 })
    } catch (err) {
      applyServerErrors(err, setError, ['rating', 'title', 'comment', 'reviewerName'])
    }
  }

  return (
    <Card title="How was your tour?">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormAlert>{formState.errors.root?.message}</FormAlert>
        <div>
          <input type="hidden" {...register('rating', { validate: (v) => v >= 1 || 'Please choose a rating' })} />
          <div className="flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n === 1 ? '' : 's'}`} onClick={() => setValue('rating', n, { shouldValidate: true })} className="p-1">
                <Star size={28} className={n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} aria-hidden />
              </button>
            ))}
          </div>
          {formState.errors.rating && (
            <p className="mt-1 text-sm text-rose-700" role="alert">
              {formState.errors.rating.message}
            </p>
          )}
        </div>
        <Field label="Title" htmlFor="rv-title" optional error={formState.errors.title?.message}>
          <input id="rv-title" className={inputCls(formState.errors.title)} {...register('title', { maxLength: { value: 200, message: 'Use 200 characters or fewer' } })} />
        </Field>
        <Field label="Your review" htmlFor="rv-comment" optional error={formState.errors.comment?.message}>
          <textarea id="rv-comment" rows={4} className={inputCls(formState.errors.comment)} {...register('comment', { maxLength: { value: 3000, message: 'Use 3000 characters or fewer' } })} />
        </Field>
        <Field label="Name to show" htmlFor="rv-name" optional error={formState.errors.reviewerName?.message}>
          <input id="rv-name" className={inputCls(formState.errors.reviewerName)} {...register('reviewerName', { maxLength: { value: 150, message: 'Use 150 characters or fewer' } })} />
        </Field>
        <button type="submit" disabled={formState.isSubmitting} className="rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60">
          {formState.isSubmitting ? 'Sending…' : 'Send review'}
        </button>
      </form>
      {share}
    </Card>
  )
}

function NoAccess({ referenceNo, message }) {
  return (
    <Container className="py-12 sm:py-16">
      <div className="mx-auto max-w-lg">
        <h1 className="text-center text-3xl font-extrabold">Your reservation</h1>
        <p className="mt-3 text-center text-slate-600">{message}</p>
        <div className="mt-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
          <LookupForm defaultReference={referenceNo} />
        </div>
      </div>
    </Container>
  )
}

export default function TrackReservationPage() {
  const params = useParams()
  const referenceNo = String(params.referenceNo || '').toUpperCase()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const urlToken = searchParams.get('t')
  const [token, setToken] = useState(() => urlToken || getToken(referenceNo))
  const [state, setState] = useState({ booking: null, error: null, loading: Boolean(token) })
  const [notice, setNotice] = useState(null)
  usePageTitle(`Reservation ${referenceNo}`)

  // Keep the token from the emailed link for this tab, and take it out of the address bar
  // so it does not stay in history or get shared by accident.
  useEffect(() => {
    if (!urlToken) return
    saveToken(referenceNo, urlToken)
    navigate(location.pathname, { replace: true, state: location.state })
  }, [urlToken, referenceNo, navigate, location.pathname, location.state])

  const load = useCallback(() => {
    if (!token) return undefined
    let active = true
    api
      .get(`/bookings/track/${encodeURIComponent(referenceNo)}`, { headers: { 'X-Booking-Token': token } })
      .then((res) => active && setState({ booking: res.data.data, error: null, loading: false }))
      .catch((err) => {
        if (!active) return
        if (err.status === 404 || err.status === 422) {
          forgetToken(referenceNo)
          setToken(null)
        }
        setState({ booking: null, error: err, loading: false })
      })
    return () => {
      active = false
    }
  }, [token, referenceNo])

  useEffect(() => load(), [load])

  if (!token) {
    const expired = state.error?.status === 404 || state.error?.status === 422
    return (
      <NoAccess
        referenceNo={referenceNo}
        message={expired ? 'This link is no longer valid (a newer link may have been sent). Enter your email below and we will send you a fresh link.' : 'To protect your details, open the private link from your confirmation email. Lost it? We can email you a new one.'}
      />
    )
  }
  if (state.loading) return <PageSkeleton />
  if (state.error) {
    return (
      <Container className="py-20">
        <ErrorState
          error={state.error}
          onRetry={() => {
            setState({ booking: null, error: null, loading: true })
            load()
          }}
        />
      </Container>
    )
  }

  const b = state.booking
  if (!b) return null
  const onChanged = (booking, message) => {
    setState({ booking, error: null, loading: false })
    if (message) setNotice(message)
  }
  // Pay online only the 50% deposit, once staff accepted the reservation; the rest is paid in person.
  const depositDue = Number(b.depositDue ?? 0)
  const showPayInfo = b.status === 'PENDING' && Boolean(b.acceptedAt) && depositDue > 0
  // Nothing to show about money on a rejected or cancelled reservation that was never paid.
  const showMoney = Boolean(b.partnerAgency) || !['REJECTED', 'CANCELLED'].includes(b.status) || Number(b.amountPaid) > 0 || b.payments?.length > 0

  return (
    <div className="bg-slate-50">
      <Container className="py-6 sm:py-10">
        <div className="mx-auto max-w-3xl">
        {location.state?.justBooked && <Confirmation booking={b} />}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">Reservation</p>
            <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-wide sm:text-3xl">
              {b.referenceNo} <CopyButton text={b.referenceNo} />
            </h1>
            {b.trip && (
              <Link to={`/trips/${encodeURIComponent(b.trip.referenceNo)}`} className="mt-1 inline-block text-sm font-semibold text-sea-700 hover:underline">
                One tour of reservation {b.trip.referenceNo}: see all tours
              </Link>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={statusKey(b)} />
            {showMoney && !b.partnerAgency && <StatusBadge status={b.paymentStatus} kind="payment" />}
          </div>
        </div>
        <p className="mt-2 text-slate-600">{statusInfo(b)?.help}</p>
        {b.status === 'REJECTED' && b.cancellationReason && <p className="mt-1 text-sm text-slate-600">Reason: {b.cancellationReason}</p>}
        {notice && (
          <div className="mt-4">
            <FormAlert tone="success">{notice}</FormAlert>
          </div>
        )}

        {/* One column, most useful first: what to do now, the trip, money, then the record. */}
        <div className="mt-6 space-y-4">
            <ReviewPanel booking={b} token={token} onChanged={onChanged} />
            <Card title="Trip">
              <p className="font-display text-lg font-bold text-brand-700">
                {b.tourPackage?.slug ? (
                  <Link to={packagePath(b.tourPackage)} className="hover:underline">
                    {b.tourPackage.title}
                  </Link>
                ) : (
                  b.tourPackage?.title
                )}
              </p>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                <li className="flex items-center gap-2">
                  <CalendarDays size={16} className="text-sea-600" aria-hidden /> {formatLongDate(b.travelDate)}
                  {b.pickupTime ? ` · pick-up at ${formatTime(b.pickupTime)}` : b.schedule?.departureTime && ` · pick-up from ${formatTime(b.schedule.departureTime)}`}
                </li>
                {b.tourPackage?.meetingPoint && (
                  <li className="flex items-center gap-2">
                    <MapPin size={16} className="text-sea-600" aria-hidden /> {b.tourPackage.meetingPoint}
                  </li>
                )}
                <li className="flex items-center gap-2">
                  <Users size={16} className="text-sea-600" aria-hidden /> {b.numTravelers} {b.tourPackage?.kind === 'VAN' ? 'passenger' : 'traveler'}
                  {b.numTravelers === 1 ? '' : 's'} · {tourTypeLabel(b.tourType, { long: true, van: b.tourPackage?.kind === 'VAN' })}
                </li>
              </ul>
              <div className="mt-3">
                <MeetingPlace
                  key={b.meetingPlace ?? ''}
                  value={b.meetingPlace}
                  editable={['PENDING', 'CONFIRMED'].includes(b.status) && b.travelDate > todayYmd()}
                  tourMeetingPoint={b.tourPackage?.meetingPoint}
                  onSave={async (meetingPlace) => {
                    const res = await api.patch(`/bookings/track/${encodeURIComponent(b.referenceNo)}/meeting-place`, { meetingPlace }, { headers: { 'X-Booking-Token': token } })
                    onChanged(res.data.data, 'Pick-up location saved. We will let our team know.')
                  }}
                />
              </div>
              {(b.travelers?.length ?? 0) < b.numTravelers ? (
                // New reservations only record the lead traveler.
                <p className="mt-5 text-sm">
                  <span className="font-semibold text-slate-500">Lead traveler: </span>
                  <span className="font-medium">{b.travelers?.find((t) => t.isLead)?.fullName ?? b.contactName}</span>
                </p>
              ) : (
                <>
                  <h3 className="mt-5 text-sm font-semibold text-slate-500">Travelers</h3>
                  <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
                    {(b.travelers ?? []).map((t) => (
                      <li key={t.id}>
                        <span className="font-medium">{t.fullName}</span>
                        <span className="text-slate-500"> · {GUEST_TYPES.find((g) => g.value === t.guestType)?.label ?? t.guestType}</span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              {b.specialRequests && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">Special requests: {b.specialRequests}</p>}
            </Card>
            {showMoney && (
              <>
            {b.partnerAgency ? (
              <Card title="Booked through">
                <p className="text-sm font-medium">{b.partnerAgency}</p>
                <p className="mt-2 text-sm text-slate-600">For payments or changes, please contact the agency you booked with.</p>
              </Card>
            ) : (
            <Card title="Payment">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">
                    {b.perVehicle ? `Whole van (${b.numTravelers} passenger${b.numTravelers === 1 ? '' : 's'})` : `${b.numTravelers} × ${peso(b.unitPrice)}`}
                  </dt>
                  <dd className="font-medium">{peso(b.totalAmount)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">50% deposit</dt>
                  <dd className="font-medium">{peso(b.depositAmount)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Paid</dt>
                  <dd className="font-medium text-sea-700">{peso(b.amountPaid)}</dd>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-2">
                  <dt className="font-semibold">Balance</dt>
                  <dd className="font-display text-xl font-bold text-brand-700" data-testid="balance">
                    {peso(b.balance)}
                  </dd>
                </div>
              </dl>
              {['PENDING', 'CONFIRMED'].includes(b.status) && Number(b.balance) > 0 && (
                <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700" data-testid="pay-plan">
                  {b.status === 'PENDING' && depositDue > 0 ? (
                    <>
                      Deposit to confirm: <strong>{peso(b.depositDue)}</strong>
                      {b.acceptedAt ? ', to pay now.' : ', to pay once we accept your reservation.'} The rest is paid in person on the tour day.
                    </>
                  ) : (
                    <>
                      {b.status === 'PENDING' ? 'Deposit received. ' : ''}Please pay the remaining <strong>{peso(b.balance)}</strong> in person on the tour day.
                    </>
                  )}
                </p>
              )}
              {b.payments?.length > 0 && (
                <>
                  <h3 className="mt-5 text-sm font-semibold text-slate-500">Payments received</h3>
                  <ul className="mt-2 divide-y divide-slate-100 text-sm">
                    {b.payments.map((p) => (
                      <li key={p.id} className="flex justify-between py-2">
                        <span>
                          {formatDate(p.paymentDate)} · {PAYMENT_METHOD[p.method] ?? p.method}
                          {p.type === 'REFUND' && ' (refund)'}
                        </span>
                        <span className="font-medium">{peso(p.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="mt-4 text-xs text-slate-500">Payments are recorded by our staff when they receive them. No payment is taken on this website.</p>
            </Card>
            )}
              </>
            )}
            {showPayInfo && <PaymentInstructions booking={b} />}
            {/* A partner agency's guest pays and cancels through that agency. */}
            {!b.partnerAgency && <PaymentClaim booking={b} token={token} onChanged={onChanged} />}
            <Card title="Contact details">
              <p className="text-sm font-medium">{b.contactName}</p>
              {b.contactEmail && <p className="text-sm text-slate-600">{b.contactEmail}</p>}
              {b.contactPhone && <p className="text-sm text-slate-600">{b.contactPhone}</p>}
              <p className="mt-3 text-xs text-slate-500">
                Need to change something?{' '}
                <Link to="/contact" className="font-semibold text-sea-700 underline">
                  Contact us
                </Link>{' '}
                with your reference number.
              </p>
            </Card>
            {b.statusHistory?.length > 0 && (
              <Card title="History">
                <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
                  {b.statusHistory.map((h, i) => (
                    <li key={i} className="text-sm">
                      <p className="font-medium text-slate-800">{historyLabel(h)}</p>
                      <p className="text-xs text-slate-500">{new Date(h.createdAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })}</p>
                      {h.remarks && <p className="text-slate-600">{h.remarks}</p>}
                    </li>
                  ))}
                </ol>
              </Card>
            )}
            {!b.partnerAgency && <CancelPanel booking={b} token={token} onChanged={onChanged} />}
        </div>
        </div>
      </Container>
    </div>
  )
}
