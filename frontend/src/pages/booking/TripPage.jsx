import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { AlertTriangle, CalendarDays, Minus, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import api from '../../lib/api'
import Container from '../../components/ui/Container'
import Button from '../../components/ui/Button'
import Photo from '../../components/ui/Photo'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import CancellationPolicy from '../../components/booking/CancellationPolicy'
import usePageTitle from '../../hooks/usePageTitle'
import useTripCart from '../../hooks/useTripCart'
import { clearTrip, removeFromTrip, updateTripItem } from '../../lib/tripCart'
import { newIdempotencyKey } from '../../lib/bookingDraft'
import { saveToken } from '../../lib/trackingToken'
import { formatLongDate, formatTime, peso } from '../../lib/format'
import { isPerVehicle, needsVehicle, packagePath, priceFor, resolveType, tourTypeLabel } from '../../lib/tourType'
import ConsentText from '../../components/booking/ConsentText'
import { EMAIL_RULES, PHONE_PATTERN, applyServerErrors } from '../../lib/formErrors'

/** One price for the whole vehicle (a private van, or a private group's chosen vehicle). */
const wholeVehicle = (i) => i.perVehicle ?? isPerVehicle(i, i.tourType)

const CONTACT_FIELDS = ['contact.name', 'contact.email', 'contact.phone', 'specialRequests']

/** Latest seats and price for each departure in the trip (the cart holds a snapshot). */
function useFreshTours(items) {
  const slugs = [...new Set(items.map((i) => i.slug))].sort().join(',')
  const [state, setState] = useState({ slugs: '', tours: {} })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!slugs) return undefined
    let active = true
    Promise.all(
      slugs.split(',').map((slug) =>
        api
          .get(`/tours/${encodeURIComponent(slug)}`)
          .then((r) => [slug, r.data.data])
          .catch((err) => [slug, err.status === 404 ? null : undefined]),
      ),
    ).then((entries) => active && setState({ slugs, tours: Object.fromEntries(entries) }))
    return () => {
      active = false
    }
  }, [slugs, version])
  return { tours: state.slugs === slugs ? state.tours : {}, refresh: () => setVersion((v) => v + 1) }
}

function TripItem({ item, price, problem, error, meetingPoint }) {
  const max = Math.max(item.minTravelers, item.maxTravelers)
  const set = (n) => updateTripItem(item.scheduleId, { numTravelers: Math.min(max, Math.max(item.minTravelers, n)) })
  const message = error || problem
  return (
    <li className={`flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 sm:flex-row sm:gap-4 ${message ? 'ring-rose-300' : 'ring-slate-200'}`}>
      {/* On phones the tour name is enough: the photo would push everything down. */}
      <div className="hidden shrink-0 overflow-hidden rounded-xl sm:block sm:h-24 sm:w-36">
        <Photo src={item.coverImageUrl} alt="" width={300} variant={item.tourId} className="h-full w-full" />
      </div>
      <div className="min-w-0 flex-1">
        <Link to={packagePath(item)} className="font-display font-bold text-brand-700 hover:underline">
          {item.title}
        </Link>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
          <CalendarDays size={14} className="text-sea-600" aria-hidden /> {formatLongDate(item.departureDate)}
          {item.departureTime && ` · ${formatTime(item.departureTime)}`}
        </p>
        <p className="mt-0.5 text-sm text-slate-600">{item.vehicleName ? `${tourTypeLabel(item.tourType, { van: item.kind === 'VAN' })} · ${item.vehicleName}` : tourTypeLabel(item.tourType, { long: true, van: item.kind === 'VAN' })}</p>
        {message && (
          <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-rose-700" role="alert">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {message}
          </p>
        )}
        <div className="mt-3">
          <label htmlFor={`mp-${item.scheduleId}`} className="mb-1 block text-xs font-medium text-slate-600">
            Pick-up location <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id={`mp-${item.scheduleId}`}
            maxLength={255}
            value={item.meetingPlace ?? ''}
            onChange={(e) => updateTripItem(item.scheduleId, { meetingPlace: e.target.value })}
            placeholder="Hotel name and address, or where we should meet you"
            aria-describedby={`mp-${item.scheduleId}-hint`}
            className={inputCls(false)}
          />
          <p id={`mp-${item.scheduleId}-hint`} className="mt-1 text-xs text-slate-500">
            {meetingPoint ? `For this tour: ${meetingPoint}. ` : ''}You can also add it later.
          </p>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2" role="group" aria-label={`Travelers for ${item.title}`}>
            <button type="button" onClick={() => set(item.numTravelers - 1)} disabled={item.numTravelers <= item.minTravelers} className="rounded-lg border border-slate-200 p-1.5 text-brand-700 disabled:opacity-40" aria-label="One traveler fewer">
              <Minus size={16} aria-hidden />
            </button>
            <span className="w-24 text-center text-sm font-semibold tabular-nums" aria-live="polite">
              {item.numTravelers} traveler{item.numTravelers === 1 ? '' : 's'}
            </span>
            <button type="button" onClick={() => set(item.numTravelers + 1)} disabled={item.numTravelers >= max} className="rounded-lg border border-slate-200 p-1.5 text-brand-700 disabled:opacity-40" aria-label="One more traveler">
              <Plus size={16} aria-hidden />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-500">
              {wholeVehicle(item) ? (
                <>
                  Whole {item.vehicleName ? 'vehicle' : 'van'} <strong className="text-brand-700">{peso(price)}</strong>
                </>
              ) : (
                <>
                  {peso(price)} × {item.numTravelers} = <strong className="text-brand-700">{peso(Number(price) * item.numTravelers)}</strong>
                </>
              )}
            </span>
            <button type="button" onClick={() => removeFromTrip(item.scheduleId)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700" aria-label={`Remove ${item.title} from your trip`}>
              <Trash2 size={18} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </li>
  )
}

export default function TripPage() {
  usePageTitle('My trip')
  const items = useTripCart()
  const navigate = useNavigate()
  const { tours, refresh } = useFreshTours(items)
  const [itemErrors, setItemErrors] = useState({})
  const { register, handleSubmit, setError, clearErrors, formState } = useForm({ defaultValues: { contact: { name: '', email: '', phone: '' }, specialRequests: '', agree: false } })
  const { errors, isSubmitting } = formState

  // One key per version of the trip: re-sending the same trip (lost response) is safe,
  // but a changed trip is a new request.
  const sig = JSON.stringify(items.map((i) => [i.scheduleId, i.numTravelers, i.tourType ?? 'JOINERS', i.vehicleId ?? null, (i.meetingPlace ?? '').trim()]))
  const [idem, setIdem] = useState(() => ({ sig, key: newIdempotencyKey() }))
  if (idem.sig !== sig) setIdem({ sig, key: newIdempotencyKey() })

  const liveOf = (i) => tours[i.slug]?.schedules?.find((s) => s.id === i.scheduleId)
  const problemOf = (i) => {
    const tour = tours[i.slug]
    if (tour === null) return 'This tour is no longer available. Please remove it.'
    if (!tour) return null // still loading, or could not check: the server checks again
    const live = liveOf(i)
    if (!live) return 'This date is no longer open. Please remove it and pick another date.'
    if (resolveType(tour, i.tourType) !== (i.tourType ?? 'JOINERS')) return `This tour is no longer offered as ${tourTypeLabel(i.tourType).toLowerCase()}. Please remove it and add it again.`
    if (needsVehicle(tour, i.tourType, i.vehicleId)) return 'This vehicle is no longer offered. Please remove the tour and add it again with another vehicle.'
    return null
  }
  // Latest price: private has the tour's private price; joiners pay the date's price.
  const priceOf = (i) => (tours[i.slug] ? priceFor(tours[i.slug], liveOf(i), i.tourType ?? 'JOINERS', i.vehicleId) : i.price)
  const total = items.reduce((sum, i) => sum + Number(priceOf(i)) * (wholeVehicle(i) ? 1 : i.numTravelers), 0)
  const travelers = items.reduce((sum, i) => sum + i.numTravelers, 0)
  const cutoff = Math.max(0, ...items.map((i) => tours[i.slug]?.cancellationCutoffDays ?? 0))

  const onSubmit = async (v) => {
    setItemErrors({})
    clearErrors('root')
    if (items.some(problemOf)) {
      setError('root', { type: 'manual', message: 'Please fix the tours marked in red first.' })
      return
    }
    const body = {
      items: items.map((i) => ({ scheduleId: i.scheduleId, numTravelers: i.numTravelers, tourType: i.tourType ?? 'JOINERS', ...(i.vehicleId && { vehicleId: i.vehicleId }), ...(i.meetingPlace?.trim() && { meetingPlace: i.meetingPlace.trim() }) })),
      contact: { name: v.contact.name.trim(), email: v.contact.email.trim(), phone: v.contact.phone.trim() },
      ...(v.specialRequests.trim() && { specialRequests: v.specialRequests.trim() }),
      acceptTerms: true,
      ...(v.website && { website: v.website }),
    }
    try {
      const res = await api.post('/bookings/trips', body, { headers: { 'Idempotency-Key': idem.key } })
      const { trip, guestAccessToken } = res.data.data
      saveToken(trip.referenceNo, guestAccessToken)
      for (const b of trip.bookings) saveToken(b.referenceNo, guestAccessToken)
      clearTrip()
      navigate(`/trips/${trip.referenceNo}`, { replace: true, state: { justBooked: true } })
    } catch (err) {
      const perItem = (Array.isArray(err.errors) ? err.errors : []).filter((e) => /^items\[\d+\]/.test(e.field))
      if (perItem.length) {
        const map = {}
        for (const e of perItem) {
          const item = items[Number(e.field.match(/^items\[(\d+)\]/)[1])]
          if (item) map[item.scheduleId] = e.message
        }
        setItemErrors(map)
        setError('root', { type: 'server', message: `${err.message}. Nothing was booked: change that tour and send again.` })
        if (err.status === 409) refresh()
        return
      }
      if (!err.status) {
        setError('root', { type: 'server', message: 'Could not reach the server. Check your connection and press Send again: you will not be booked twice.' })
        return
      }
      applyServerErrors(err, setError, CONTACT_FIELDS)
    }
  }

  if (items.length === 0) {
    return (
      <Container className="py-20 text-center">
        <h1 className="text-3xl font-extrabold">Your trip is empty</h1>
        <p className="mx-auto mt-3 max-w-md text-slate-600">Planning more than one tour? Open a tour, pick a date and choose “Add to my trip”. Then reserve them all together here.</p>
        <Button to="/tours" size="lg" className="mt-6">
          Browse tours
        </Button>
      </Container>
    )
  }

  return (
    <Container className="py-6 sm:py-14">
      <h1 className="text-3xl font-extrabold sm:text-4xl">My trip</h1>
      <p className="mt-2 text-slate-600">Reserve all your tours at once. Once our team accepts them, you pay a 50% deposit to confirm your tours. The rest is paid in person on the tour day.</p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 grid gap-6 sm:mt-8 lg:grid-cols-3 lg:gap-8">
        {/* Honeypot: hidden from people, filled in by bots. */}
        <div className="hidden" aria-hidden>
          <label>
            Website <input tabIndex={-1} autoComplete="off" {...register('website')} />
          </label>
        </div>
        <div className="space-y-6 sm:space-y-8 lg:col-span-2">
          <section aria-labelledby="trip-tours">
            <h2 id="trip-tours" className="mb-3 text-xl font-bold">
              Tours ({items.length})
            </h2>
            <ul className="space-y-3">
              {items.map((i) => (
                <TripItem key={i.scheduleId} item={i} price={priceOf(i)} problem={problemOf(i)} error={itemErrors[i.scheduleId]} meetingPoint={tours[i.slug]?.meetingPoint} />
              ))}
            </ul>
            <Link to="/tours" className="mt-3 inline-block text-sm font-semibold text-sea-700 hover:underline">
              + Add another tour
            </Link>
          </section>

          <section aria-labelledby="trip-lead" className="rounded-2xl bg-white px-4 py-5 ring-1 ring-slate-200 sm:p-6">
            <h2 id="trip-lead" className="text-xl font-bold">
              Lead traveler details
            </h2>
            <p className="mt-1 text-sm text-slate-600">We only need the lead traveler, the person in charge of the group. The confirmation and your private trip link are sent to this email.</p>
            <div className="mt-4 space-y-4">
              <Field label="Lead traveler's full name (as on ID)" htmlFor="trip-name" error={errors.contact?.name?.message}>
                <input id="trip-name" autoComplete="name" className={inputCls(errors.contact?.name)} aria-invalid={errors.contact?.name ? true : undefined} {...register('contact.name', { maxLength: { value: 200, message: 'Use 200 characters or fewer' }, validate: (v) => v.trim().length > 0 || 'Please enter your full name' })} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email" htmlFor="trip-email" error={errors.contact?.email?.message}>
                  <input id="trip-email" type="email" autoComplete="email" className={inputCls(errors.contact?.email)} aria-invalid={errors.contact?.email ? true : undefined} {...register('contact.email', EMAIL_RULES)} />
                </Field>
                <Field label="Mobile number" htmlFor="trip-phone" error={errors.contact?.phone?.message} hint="Include the country code if outside the Philippines, e.g. +44 7700 900123.">
                  <input id="trip-phone" type="tel" autoComplete="tel" className={inputCls(errors.contact?.phone)} aria-invalid={errors.contact?.phone ? true : undefined} {...register('contact.phone', { required: 'Please enter your mobile number', pattern: PHONE_PATTERN })} />
                </Field>
              </div>
              <Field label="Special requests" htmlFor="trip-requests" optional error={errors.specialRequests?.message} hint="Dietary needs, mobility assistance…">
                <textarea id="trip-requests" rows={3} className={inputCls(errors.specialRequests)} {...register('specialRequests', { maxLength: { value: 1000, message: 'Use 1000 characters or fewer' } })} />
              </Field>
            </div>
          </section>

          <CancellationPolicy cutoffDays={cutoff} />
          <div>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-sea-600" aria-invalid={errors.agree ? true : undefined} {...register('agree', { validate: (v) => v || 'Please agree to the Terms of Booking and the Privacy Policy' })} />
              <ConsentText lead="I have checked my trip and" />
            </label>
            {errors.agree && (
              <p className="mt-1 text-sm text-rose-700" role="alert">
                {errors.agree.message}
              </p>
            )}
          </div>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-2xl bg-white px-4 py-5 shadow-lg ring-1 ring-slate-200 sm:p-6">
            <h2 className="text-lg font-bold">Trip summary</h2>
            <dl className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Tours</dt>
                <dd className="font-medium">{items.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Traveler places</dt>
                <dd className="font-medium">{travelers}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <dt className="font-semibold">Estimated total</dt>
                <dd className="font-display text-2xl font-bold text-brand-700" data-testid="trip-total">
                  {peso(total)}
                </dd>
              </div>
            </dl>
            <div className="mt-4">
              <FormAlert>{errors.root?.message}</FormAlert>
            </div>
            <Button type="submit" size="lg" disabled={isSubmitting} className="mt-4 w-full">
              {isSubmitting ? 'Sending…' : `Send ${items.length} reservation${items.length === 1 ? '' : 's'}`}
            </Button>
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-sea-50 p-3 text-xs text-sea-900">
              <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden /> No payment on this website. All tours are reserved together, or none are: you will never be left with half a trip.
            </p>
          </div>
        </aside>
      </form>
    </Container>
  )
}
