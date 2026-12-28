import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { CalendarDays, ChevronLeft, ChevronRight, ShieldCheck, Users } from 'lucide-react'
import api from '../../lib/api'
import Container from '../../components/ui/Container'
import Photo from '../../components/ui/Photo'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import Stepper from '../../components/booking/Stepper'
import CancellationPolicy from '../../components/booking/CancellationPolicy'
import NotFoundPage from '../public/NotFoundPage'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { formatDate, formatLongDate, formatTime, lines, peso } from '../../lib/format'
import { EMAIL_RULES, PHONE_PATTERN } from '../../lib/formErrors'
import { clearDraft, loadDraft, newIdempotencyKey, saveDraft } from '../../lib/bookingDraft'
import { MEETING_PLACE_RULES } from '../../lib/meetingPlace'
import ConsentText from '../../components/booking/ConsentText'
import DepartureCalendar from '../../components/booking/DepartureCalendar'
import { isPerVehicle, isVan, needsVehicle, offeredTypes, packagePath, priceFor, priceUnit, resolveType, totalFor, tourTypeLabel, vehicleFor } from '../../lib/tourType'
import { saveToken } from '../../lib/trackingToken'

// Joiners/private and the number of travelers are chosen on the tour page (Reserve now passes them
// on), so the form only asks for the date, the lead traveler's details and a final check.
const STEPS = ['Date', 'Lead traveler', 'Review', 'Confirmation']
const [DATE, CONTACT, REVIEW] = [0, 1, 2]

const initialValues = () => ({
  scheduleId: null,
  tourType: null,
  vehicleId: null, // a private group's vehicle, chosen on the tour page
  numTravelers: 0, // set from the tour page
  contact: { name: '', email: '', phone: '' },
  specialRequests: '',
  meetingPlace: '',
  agree: false,
})

/** "contact[name]"-style paths from the API → "contact.name" (react-hook-form). */
const toFormPath = (field) => String(field).replace(/\[(\d+)\]/g, '.$1')

function stepOfField(path) {
  if (path.startsWith('scheduleId')) return DATE
  if (path.startsWith('contact') || path.startsWith('specialRequests') || path.startsWith('meetingPlace') || path.startsWith('travelers')) return CONTACT
  return REVIEW
}

/** Which fields each step checks before moving on. */
function fieldsOfStep(step) {
  if (step === DATE) return ['scheduleId']
  if (step === CONTACT) return ['contact.name', 'contact.email', 'contact.phone', 'meetingPlace', 'specialRequests']
  return ['agree']
}

/** "Private tour · Van (up to 12)" when a vehicle was chosen. */
const typeText = (tour, tourType, vehicleId) => {
  const vehicle = vehicleFor(tour, vehicleId)
  return vehicle ? `${tourTypeLabel(tourType, { van: isVan(tour) })} · ${vehicle.name}` : tourTypeLabel(tourType, { long: true, van: isVan(tour) })
}

function Summary({ tour, schedule, numTravelers, tourType, vehicleId }) {
  const price = priceFor(tour, schedule, tourType, vehicleId)
  const van = isVan(tour)
  const wholeVan = isPerVehicle(tour, tourType)
  return (
    <aside className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200" aria-label="Reservation summary">
      {/* On phones the summary comes after the form, so the big photo is left out there. */}
      <div className="hidden aspect-[16/9] bg-slate-200 sm:block">
        <Photo src={tour.coverImageUrl} alt="" width={600} variant={tour.id} className="h-full w-full" />
      </div>
      <div className="space-y-3 p-4 text-sm sm:p-5">
        <p className="font-display text-lg font-bold text-brand-700">{tour.title}</p>
        <p className="text-slate-600" data-testid="summary-type">{tourType ? typeText(tour, tourType, vehicleId) : van ? 'Shared or private van: not chosen yet' : 'Joiners or private: not chosen yet'}</p>
        <p className="flex items-center gap-2 text-slate-600">
          <CalendarDays size={16} aria-hidden />
          {schedule ? `${formatLongDate(schedule.departureDate)}${schedule.departureTime ? ` · ${formatTime(schedule.departureTime)}` : ''}` : 'Choose a date'}
        </p>
        <p className="flex items-center gap-2 text-slate-600">
          <Users size={16} aria-hidden /> {numTravelers} {van ? 'passenger' : 'traveler'}
          {numTravelers === 1 ? '' : 's'}
          {tourType && (wholeVan ? <> · whole {priceUnit(tour, tourType)} {peso(price)}</> : <> × {peso(price)}</>)}
        </p>
        <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
          <span className="font-semibold text-slate-700">Estimated total</span>
          <span className="font-display text-2xl font-bold text-brand-700" data-testid="summary-total">
            {tourType ? peso(totalFor(tour, schedule, tourType, numTravelers, vehicleId)) : '—'}
          </span>
        </div>
        <p className="flex items-start gap-2 rounded-lg bg-sea-50 p-3 text-xs text-sea-900">
          <ShieldCheck size={16} className="shrink-0" aria-hidden /> No payment on this website. Once we accept your reservation, you pay a 50% deposit ({peso(totalFor(tour, schedule, tourType, numTravelers, vehicleId) / 2)}) to confirm it. The rest is paid in person on the tour day.
        </p>
      </div>
    </aside>
  )
}

function PickedDate({ schedule, price, unit = 'person' }) {
  if (!schedule)
    return (
      <p className="flex items-center gap-2 self-start rounded-xl bg-slate-50 p-4 text-sm text-slate-600 ring-1 ring-slate-200">
        <CalendarDays size={18} className="shrink-0 text-slate-400" aria-hidden /> Pick a highlighted day in the calendar.
      </p>
    )
  return (
    <div className="self-start rounded-xl bg-sea-50 p-3 ring-1 ring-sea-200 sm:p-4" aria-live="polite">
      <p className="text-xs font-semibold uppercase tracking-wider text-sea-700">Your departure</p>
      <p className="mt-1 font-display text-lg font-bold text-brand-800">{formatDate(schedule.departureDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
      <p className="mt-1 text-sm text-slate-600">
        {schedule.departureTime ? `Pick-up from ${formatTime(schedule.departureTime)} · ` : ''}
        {peso(price)} {unit === 'person' ? 'per person' : `for the whole ${unit}`}
      </p>
    </div>
  )
}

function StepDate({ tour, schedules, errors, selectedId, onPick, tourType, vehicleId }) {
  // Private has one price for every date; joiners pay each date's price.
  const priceOf = (s) => priceFor(tour, s, tourType, vehicleId)
  const unit = priceUnit(tour, tourType)
  const perText = unit === 'person' ? 'per person' : `for the whole ${unit}`
  return (
    <fieldset>
      <legend className="sr-only">Departure date</legend>
      {schedules.length === 0 ? (
        <p className="rounded-lg bg-slate-50 p-4 text-slate-600">
          No open departure dates right now.{' '}
          <Link to="/contact" className="font-semibold text-sea-700 underline">
            Contact us
          </Link>{' '}
          for upcoming schedules.
        </p>
      ) : schedules.length > 6 ? (
        // Tours that run every day have months of dates: pick from a calendar.
        <div className="grid gap-6 sm:grid-cols-[minmax(0,22rem)_1fr]">
          <DepartureCalendar schedules={schedules} selectedId={selectedId} onSelect={onPick} />
          <PickedDate schedule={schedules.find((s) => s.id === selectedId)} price={priceOf(schedules.find((s) => s.id === selectedId))} unit={unit} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {schedules.map((s) => {
            const checked = selectedId === s.id
            return (
              <label
                key={s.id}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 transition sm:p-4 ${
                  checked ? 'border-sea-500 bg-sea-50 ring-2 ring-sea-200' : 'border-slate-200 hover:border-sea-300'
                }`}
              >
                <span>
                  <span className="block font-semibold text-brand-700">{formatDate(s.departureDate, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })}</span>
                  <span className="block text-xs text-slate-500">
                    {s.departureTime && `Pick-up from ${formatTime(s.departureTime)} · `}
                    {peso(priceOf(s))} {perText}
                  </span>
                </span>
                <input type="radio" name="scheduleId" value={s.id} checked={checked} className="h-5 w-5 accent-sea-600" onChange={() => onPick(s.id)} />
              </label>
            )
          })}
        </div>
      )}
      {errors.scheduleId && (
        <p className="mt-3 text-sm text-rose-700" role="alert">
          {errors.scheduleId.message}
        </p>
      )}
    </fieldset>
  )
}

function StepContact({ register, errors, numTravelers, requirements, meetingPoint }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        We only need the details of the <strong>lead traveler</strong>
        {numTravelers > 1 ? `, the person in charge of your group of ${numTravelers}` : ''}. We send the confirmation and your private tracking link to this email. No account or password needed.
      </p>
      {requirements.length > 0 && (
        <div className="rounded-xl bg-brand-50 p-3 text-sm text-brand-900 sm:p-4">
          <p className="font-semibold">Travel requirements</p>
          <ul className="mt-1 list-disc pl-5">
            {requirements.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      <Field label="Lead traveler's full name (as on ID)" htmlFor="contact-name" error={errors.contact?.name?.message}>
        <input id="contact-name" autoComplete="name" className={inputCls(errors.contact?.name)} aria-invalid={errors.contact?.name ? true : undefined} {...register('contact.name', { required: 'Please enter your full name', maxLength: { value: 200, message: 'Use 200 characters or fewer' }, validate: (v) => v.trim().length > 0 || 'Please enter your full name' })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" htmlFor="contact-email" error={errors.contact?.email?.message}>
          <input id="contact-email" type="email" autoComplete="email" className={inputCls(errors.contact?.email)} aria-invalid={errors.contact?.email ? true : undefined} {...register('contact.email', EMAIL_RULES)} />
        </Field>
        <Field label="Mobile number" htmlFor="contact-phone" error={errors.contact?.phone?.message} hint="For example 0917 123 4567. We may text or call about pick-up.">
          <input id="contact-phone" type="tel" autoComplete="tel" className={inputCls(errors.contact?.phone)} aria-invalid={errors.contact?.phone ? true : undefined} {...register('contact.phone', { required: 'Please enter your mobile number', pattern: PHONE_PATTERN })} />
        </Field>
      </div>
      <Field label="Pick-up location" htmlFor="meetingPlace" optional error={errors.meetingPlace?.message} hint={`${meetingPoint ? `For this tour: ${meetingPoint}. ` : ''}Your hotel name and address, or where we should meet you. Not sure yet? You can add it later from your reservation page.`}>
        <input id="meetingPlace" autoComplete="street-address" placeholder="e.g. Hotel name, street, Puerto Princesa" className={inputCls(errors.meetingPlace)} aria-invalid={errors.meetingPlace ? true : undefined} {...register('meetingPlace', MEETING_PLACE_RULES)} />
      </Field>
      <Field label="Special requests" htmlFor="specialRequests" optional error={errors.specialRequests?.message} hint="Dietary needs, mobility assistance…">
        <textarea id="specialRequests" rows={3} className={inputCls(errors.specialRequests)} {...register('specialRequests', { maxLength: { value: 1000, message: 'Use 1000 characters or fewer' } })} />
      </Field>
    </div>
  )
}

function Row({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
      <dt className="w-40 shrink-0 text-sm text-slate-500">{label}</dt>
      <dd className="text-sm font-medium text-slate-800">{children}</dd>
    </div>
  )
}

function ReviewSection({ title, step, goTo, children }) {
  return (
    <section>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-brand-700">{title}</h3>
        <button type="button" onClick={() => goTo(step)} className="text-sm font-semibold text-sea-700 hover:underline" aria-label={`Edit ${title.toLowerCase()}`}>
          Edit
        </button>
      </div>
      {children}
    </section>
  )
}

function StepReview({ values, tour, schedule, tourType, vehicleId, register, errors, goTo }) {
  const change = (
    <Link to={packagePath(tour)} className="ml-2 text-sm font-semibold text-sea-700 hover:underline">
      Change
    </Link>
  )
  const price = priceFor(tour, schedule, tourType, vehicleId)
  return (
    <div className="space-y-6">
      <ReviewSection title="Trip" step={DATE} goTo={goTo}>
        <dl className="divide-y divide-slate-100">
          <Row label={isVan(tour) ? 'Van transfer' : 'Tour'}>{tour.title}</Row>
          <Row label={isVan(tour) ? 'Van' : 'Tour type'}>
            {typeText(tour, tourType, vehicleId)}
            {change}
          </Row>
          <Row label="Date">
            {formatLongDate(schedule?.departureDate)}
            {schedule?.departureTime && ` · pick-up from ${formatTime(schedule.departureTime)}`}
          </Row>
          {tour.meetingPoint && <Row label="Meeting point">{tour.meetingPoint}</Row>}
          <Row label={isVan(tour) ? 'Passengers' : 'Travelers'}>
            {isPerVehicle(tour, tourType) ? (
              <>
                {values.numTravelers} · whole {priceUnit(tour, tourType)} <strong>{peso(price)}</strong>
              </>
            ) : (
              <>
                {values.numTravelers} × {peso(price)} = <strong>{peso(Number(price) * values.numTravelers)}</strong>
              </>
            )}
            {change}
          </Row>
        </dl>
      </ReviewSection>
      <ReviewSection title="Lead traveler" step={CONTACT} goTo={goTo}>
        <dl className="divide-y divide-slate-100">
          <Row label="Name">{values.contact.name}</Row>
          <Row label="Email">{values.contact.email}</Row>
          <Row label="Mobile">{values.contact.phone}</Row>
          <Row label="Pick-up location">{values.meetingPlace?.trim() || <span className="font-normal italic text-slate-500">Not given yet: you can add it later</span>}</Row>
          {values.specialRequests?.trim() && <Row label="Special requests">{values.specialRequests}</Row>}
        </dl>
      </ReviewSection>
      <CancellationPolicy cutoffDays={tour.cancellationCutoffDays} />
      <div>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-sea-600" aria-invalid={errors.agree ? true : undefined} {...register('agree', { validate: (v) => v || 'Please agree to the Terms of Booking and the Privacy Policy' })} />
          <ConsentText lead="I have checked the details above and" />
        </label>
        {errors.agree && (
          <p className="mt-1 text-sm text-rose-700" role="alert">
            {errors.agree.message}
          </p>
        )}
      </div>
    </div>
  )
}

const STEP_TITLES = {
  [DATE]: 'Choose your departure date',
  [CONTACT]: 'Lead traveler details',
  [REVIEW]: 'Review and send your reservation',
}

export default function BookingWizardPage() {
  const { slug } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { data: tour, loading, error, reload } = useApi(`/tours/${encodeURIComponent(slug)}`)
  usePageTitle(tour ? `Reserve: ${tour.title}` : 'Reserve your tour')

  // Restore an unfinished reservation from this tab, if any. ?schedule= (from the tour page) wins.
  const [draft] = useState(() => loadDraft(slug))
  const requestedSchedule = Number(searchParams.get('schedule')) || null
  const requestedType = ['JOINERS', 'PRIVATE'].includes(searchParams.get('type')) ? searchParams.get('type') : null
  const requestedVehicle = searchParams.get('vehicle') || null
  const requestedTravelers = Math.max(0, Math.floor(Number(searchParams.get('travelers')) || 0)) // chosen on the tour page
  const [stepState, setStep] = useState(() => (draft && (!requestedSchedule || requestedSchedule === draft.values?.scheduleId) ? Math.min(draft.step ?? 0, REVIEW) : 0))
  const [idempotencyKey, setIdempotencyKey] = useState(() => draft?.idempotencyKey || newIdempotencyKey())
  const headingRef = useRef(null)
  const firstRender = useRef(true)

  const form = useForm({
    mode: 'onTouched',
    defaultValues: { ...initialValues(), ...draft?.values, ...(requestedSchedule && { scheduleId: requestedSchedule }), ...(requestedType && { tourType: requestedType, vehicleId: requestedVehicle }), ...(requestedTravelers && { numTravelers: requestedTravelers }), agree: false },
  })
  const { register, control, handleSubmit, trigger, setValue, getValues, setError, clearErrors, formState } = form
  const { errors, isSubmitting } = formState
  const values = useWatch({ control })

  const schedules = useMemo(() => tour?.schedules ?? [], [tour])
  const schedule = schedules.find((s) => s.id === values.scheduleId) ?? null
  // A tour offering both joiners and private has no default: the guest must pick one.
  const mustChooseType = offeredTypes(tour).length > 1
  const tourType = mustChooseType ? (offeredTypes(tour).includes(values.tourType) ? values.tourType : null) : resolveType(tour, null)
  // A private group's vehicle (only when the tour lists vehicles).
  const vehicleId = tourType === 'PRIVATE' ? (vehicleFor(tour, values.vehicleId)?.id ?? null) : null
  const minTravelers = Math.max(1, tour?.minTravelers ?? 1)
  // A restored draft may point at a date that has since closed: start again from the date.
  const step = stepState > DATE && !schedule && tour ? DATE : stepState
  const maxTravelers = Math.max(minTravelers, Math.min(tour?.maxTravelersPerBooking ?? 50, 50))

  // Save progress (this tab only) so a refresh does not lose what was typed.
  useEffect(() => {
    if (!tour) return
    const rest = { ...values }
    delete rest.agree
    saveDraft(slug, { values: rest, step, idempotencyKey })
  }, [values, step, slug, tour, idempotencyKey])

  // Move focus to the step heading for keyboard and screen reader users.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    headingRef.current?.focus()
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }, [step])

  if (loading) return <Loading className="min-h-[60vh]" />
  if (error?.status === 404) return <NotFoundPage what="tour" />
  if (error) {
    return (
      <Container className="py-20">
        <ErrorState error={error} onRetry={reload} />
      </Container>
    )
  }
  if (!tour) return null
  // Reached without choosing travelers (or joiners/private, or the vehicle) on the tour page: choose there first.
  const count = values.numTravelers
  if (!Number.isInteger(count) || count < minTravelers || count > maxTravelers || !tourType || needsVehicle(tour, tourType, vehicleId)) {
    return <Navigate to={packagePath(tour)} replace state={{ chooseFirst: true }} />
  }

  const goTo = (s) => {
    clearErrors('root')
    setStep(s)
  }

  const pickSchedule = (id) => {
    setValue('scheduleId', id, { shouldValidate: true })
  }

  const next = async () => {
    clearErrors('root')
    if (step === DATE) {
      const s = schedules.find((x) => x.id === getValues('scheduleId'))
      if (!s) {
        setError('scheduleId', { type: 'manual', message: 'Please choose a departure date' })
        return
      }
    }
    const ok = await trigger(fieldsOfStep(step))
    if (!ok) return
    goTo(step + 1)
  }

  const onSubmit = async (v) => {
    const body = {
      scheduleId: v.scheduleId,
      tourType,
      ...(vehicleId && { vehicleId }),
      numTravelers: v.numTravelers,
      // The lead traveler is the person booking; the API creates them from the contact name.
      contact: { name: v.contact.name.trim(), email: v.contact.email.trim(), phone: v.contact.phone.trim() },
      ...(v.specialRequests?.trim() && { specialRequests: v.specialRequests.trim() }),
      ...(v.meetingPlace?.trim() && { meetingPlace: v.meetingPlace.trim() }),
      acceptTerms: true,
      ...(v.website && { website: v.website }),
    }
    try {
      const res = await api.post('/bookings', body, { headers: { 'Idempotency-Key': idempotencyKey } })
      const { booking, guestAccessToken } = res.data.data
      saveToken(booking.referenceNo, guestAccessToken)
      clearDraft(slug)
      navigate(`/bookings/track/${booking.referenceNo}`, { replace: true, state: { justBooked: true } })
    } catch (err) {
      handleSubmitError(err)
    }
  }

  function handleSubmitError(err) {
    if (!err.status) {
      // The request may or may not have reached us. Re-sending is safe: the same Idempotency-Key
      // returns the same reservation instead of creating a second one.
      setError('root', { type: 'server', message: 'Could not reach the server. Check your connection and press “Send reservation” again. You will not be booked twice.' })
      return
    }
    if (err.status === 429) {
      setError('root', { type: 'server', message: err.message || 'Too many attempts. Please wait a few minutes and try again.' })
      return
    }
    const fieldErrors = (Array.isArray(err.errors) ? err.errors : []).filter((e) => e?.field && e.field !== 'idempotency-key')
    if (err.status === 422 && fieldErrors.length) {
      for (const e of fieldErrors) setError(toFormPath(e.field), { type: 'server', message: e.message })
      const target = Math.min(...fieldErrors.map((e) => stepOfField(toFormPath(e.field))))
      setStep(target)
      setError('root', { type: 'server', message: err.message || 'Please check the highlighted fields.' })
      return
    }
    if (err.status === 409 && /already used/i.test(err.message)) {
      // The key was used with another email (e.g. contact changed after a lost response): start a new request.
      setIdempotencyKey(newIdempotencyKey())
      setError('root', { type: 'server', message: 'Your details changed since the last attempt. Please press “Send reservation” again.' })
      return
    }
    if (err.status === 409 || err.status === 404) {
      // The date closed or passed meanwhile. Show the fresh dates and go back to the date step.
      reload()
      setStep(DATE)
      const advice = /please/i.test(err.message) ? '' : '. Please choose another date.'
      setError('root', { type: 'server', message: `${err.message}${advice}` })
      return
    }
    setError('root', { type: 'server', message: err.message || 'Something went wrong. Please try again.' })
  }

  const onContinue = (e) => {
    e.preventDefault()
    next()
  }

  const requirements = lines(tour.travelRequirements)

  return (
    <div className="bg-slate-50">
      <Container className="py-6 sm:py-12">
        <Link to={packagePath(tour)} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-sea-700 hover:underline">
          <ChevronLeft size={16} aria-hidden /> {isVan(tour) ? 'Back to the van transfer' : 'Back to tour'}
        </Link>
        <h1 className="text-2xl font-extrabold sm:text-3xl">Reserve: {tour.title}</h1>
        <p className="mt-1 text-sm text-slate-600">No account needed. It takes about 3 minutes.</p>
        <div className="mt-6">
          <Stepper steps={STEPS} current={step} />
        </div>

        <div className="mt-6 grid gap-6 sm:mt-8 lg:grid-cols-[1fr_340px] lg:gap-8">
          <form onSubmit={step === REVIEW ? handleSubmit(onSubmit) : onContinue} noValidate className="rounded-2xl bg-white px-4 py-5 ring-1 ring-slate-200 sm:p-8">
            {/* Honeypot: hidden from people, filled in by bots. */}
            <div className="hidden" aria-hidden>
              <label>
                Website <input tabIndex={-1} autoComplete="off" {...register('website')} />
              </label>
            </div>
            <h2 ref={headingRef} tabIndex={-1} className="mb-4 text-xl font-bold outline-none sm:mb-5">
              {STEP_TITLES[step]}
            </h2>
            {/* Space only when there is a message to show. */}
            <div className={errors.root?.message ? 'mb-5' : ''}>
              <FormAlert>{errors.root?.message}</FormAlert>
            </div>

            {step === DATE && <StepDate tour={tour} schedules={schedules} errors={errors} selectedId={values.scheduleId} onPick={pickSchedule} tourType={tourType} vehicleId={vehicleId} />}
            {step === CONTACT && <StepContact register={register} errors={errors} numTravelers={values.numTravelers} requirements={requirements} meetingPoint={tour.meetingPoint} />}
            {step === REVIEW && <StepReview values={values} tour={tour} schedule={schedule} tourType={tourType} vehicleId={vehicleId} register={register} errors={errors} goTo={goTo} />}

            {/* On phones the actions stick to the bottom of the screen, so a long
                date list never hides the Continue button. */}
            <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center gap-2 sm:gap-3 border-t border-slate-100 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:-mx-8 sm:mt-8 sm:px-8 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0 lg:pt-6 lg:backdrop-blur-none">
              {step > DATE ? (
                <button type="button" onClick={() => goTo(step - 1)} className="-ml-3 inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 sm:ml-0 sm:px-4">
                  <ChevronLeft size={16} aria-hidden /> Back
                </button>
              ) : null}
              <p className="ml-auto text-right text-xs leading-tight text-slate-500 lg:hidden">
                Total
                <span className="block font-display text-base font-bold text-brand-700">{tourType ? peso(totalFor(tour, schedule, tourType, values.numTravelers || 0, vehicleId)) : '—'}</span>
              </p>
              <span className="hidden lg:block lg:flex-1" />
              {step < REVIEW ? (
                <button type="submit" disabled={step === DATE && schedules.length === 0} className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-brand-700 px-5 text-sm font-semibold sm:px-6 text-white hover:bg-brand-800 disabled:opacity-50">
                  Continue <ChevronRight size={16} aria-hidden />
                </button>
              ) : (
                <button type="submit" disabled={isSubmitting} className="min-h-11 whitespace-nowrap rounded-lg bg-accent-600 px-4 text-sm font-semibold sm:px-6 sm:text-base text-white hover:bg-accent-700 disabled:opacity-60">
                  {isSubmitting ? 'Sending…' : 'Send reservation'}
                </button>
              )}
            </div>
          </form>
          <div className="lg:sticky lg:top-24 lg:self-start">
            <Summary tour={tour} schedule={schedule} tourType={tourType} vehicleId={vehicleId} numTravelers={values.numTravelers || 0} />
          </div>
        </div>
      </Container>
    </div>
  )
}
