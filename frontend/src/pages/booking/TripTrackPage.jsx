import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CalendarDays, CheckCircle2, ChevronRight, Users } from 'lucide-react'
import api from '../../lib/api'
import Container from '../../components/ui/Container'
import { ErrorState, Loading } from '../../components/ui/States'
import StatusBadge from '../../components/booking/StatusBadge'
import PaymentInstructions from '../../components/booking/PaymentInstructions'
import { statusKey } from '../../lib/bookingStatus'
import LookupForm from '../../components/booking/LookupForm'
import usePageTitle from '../../hooks/usePageTitle'
import { formatLongDate, formatTime, peso } from '../../lib/format'
import { forgetToken, getToken, saveToken } from '../../lib/trackingToken'

/** /trips/:ref: a reservation of several tours (sent together from the cart), opened with its private link. */
export default function TripTrackPage() {
  const params = useParams()
  const referenceNo = String(params.referenceNo || '').toUpperCase()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const urlToken = searchParams.get('t')
  const [token, setToken] = useState(() => urlToken || getToken(referenceNo))
  const [state, setState] = useState({ trip: null, error: null })
  usePageTitle(`Reservation ${referenceNo}`)

  // Keep the token from the emailed link for this tab, and take it out of the address bar.
  useEffect(() => {
    if (!urlToken) return
    saveToken(referenceNo, urlToken)
    navigate(location.pathname, { replace: true, state: location.state })
  }, [urlToken, referenceNo, navigate, location.pathname, location.state])

  useEffect(() => {
    if (!token) return undefined
    let active = true
    api
      .get(`/bookings/trips/${encodeURIComponent(referenceNo)}`, { headers: { 'X-Booking-Token': token } })
      .then((res) => {
        if (!active) return
        // The trip link also opens each reservation's own page.
        for (const b of res.data.data.bookings) saveToken(b.referenceNo, token)
        setState({ trip: res.data.data, error: null })
      })
      .catch((err) => {
        if (!active) return
        if (err.status === 404 || err.status === 422) {
          forgetToken(referenceNo)
          setToken(null)
        }
        setState({ trip: null, error: err })
      })
    return () => {
      active = false
    }
  }, [token, referenceNo])

  if (!token) {
    const expired = state.error?.status === 404 || state.error?.status === 422
    return (
      <Container className="max-w-xl py-16">
        <h1 className="text-3xl font-extrabold">Reservation {referenceNo}</h1>
        <p className="mt-3 text-slate-600">{expired ? 'This link is not valid any more. ' : ''}Enter your reference number and email and we will send you a new private link.</p>
        <div className="mt-6">
          <LookupForm defaultReference={referenceNo} />
        </div>
      </Container>
    )
  }
  if (state.error) {
    return (
      <Container className="py-20">
        <ErrorState error={state.error} />
      </Container>
    )
  }
  const t = state.trip
  if (!t) return <Loading className="min-h-[60vh]" />
  // The 50% deposit still to pay on the tours we accepted (the rest is paid in person on the tour day).
  const depositDue = t.bookings.filter((b) => b.status === 'PENDING' && b.acceptedAt).reduce((sum, b) => sum + Number(b.depositDue ?? 0), 0)

  return (
    <Container className="max-w-4xl py-6 sm:py-14">
      {location.state?.justBooked && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl bg-sea-50 p-4 text-sea-900 ring-1 ring-sea-200 sm:p-5" role="status">
          <CheckCircle2 size={24} className="shrink-0 text-emerald-600" aria-hidden />
          <div>
            <p className="font-semibold">Your reservation was sent: {t.bookings.length} tours.</p>
            <p className="mt-1 text-sm">We emailed the details and your private link to {t.contactEmail}. Our team checks your dates and emails you once it is accepted; then you pay a 50% deposit to confirm it. The rest is paid in person on the tour day.</p>
          </div>
        </div>
      )}
      <p className="text-sm font-semibold uppercase tracking-wider text-sea-700">Your reservation</p>
      <h1 className="mt-1 font-mono text-3xl font-extrabold sm:text-4xl">{t.referenceNo}</h1>
      <p className="mt-2 text-slate-600">
        Lead traveler: <span className="font-medium text-slate-800">{t.contactName}</span> · Estimated total <strong className="text-brand-700">{peso(t.totalAmount)}</strong>
      </p>

      <ul className="mt-6 space-y-3 sm:mt-8">
        {t.bookings.map((b) => (
          <li key={b.id}>
            <Link to={`/bookings/track/${b.referenceNo}`} className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 transition hover:ring-sea-300 sm:flex-row sm:items-center sm:p-5">
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-bold text-brand-700">{b.tourPackage?.title}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <CalendarDays size={14} className="text-sea-600" aria-hidden /> {formatLongDate(b.travelDate)}
                    {b.schedule?.departureTime && ` · ${formatTime(b.schedule.departureTime)}`}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Users size={14} className="text-sea-600" aria-hidden /> {b.numTravelers} traveler{b.numTravelers === 1 ? '' : 's'}
                  </span>
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-slate-500">{b.referenceNo}</span>
                  <StatusBadge status={statusKey(b)} />
                  <StatusBadge status={b.paymentStatus} kind="payment" />
                </p>
              </div>
              <div className="flex flex-col gap-1 border-t border-slate-100 pt-3 sm:items-end sm:border-0 sm:pt-0">
                <span className="font-semibold tabular-nums text-brand-700">{peso(b.totalAmount)}</span>
                <span className="flex items-center gap-1 text-sm font-semibold text-sea-700">
                  Details, payment and cancellation <ChevronRight size={16} aria-hidden />
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {depositDue > 0 && (
        <div className="mt-6">
          <PaymentInstructions booking={{ referenceNo: t.referenceNo, status: 'PENDING', acceptedAt: true, depositDue }} />
        </div>
      )}
      <p className="mt-6 text-sm text-slate-500">Keep the email we sent you: its link is your private access to this reservation. Open a tour for its details, to tell us you paid, or to cancel just that tour.</p>
    </Container>
  )
}
