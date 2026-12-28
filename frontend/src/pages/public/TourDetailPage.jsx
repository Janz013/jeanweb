import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams, useNavigate } from 'react-router-dom'
import { Backpack, CalendarDays, Check, ChevronDown, ChevronLeft, Clock, Info, ListPlus, MapPin, Minus, Plus, ShieldCheck, Users, X as XIcon } from 'lucide-react'
import Container from '../../components/ui/Container'
import Photo from '../../components/ui/Photo'
import MoreList from '../../components/ui/MoreList'
import ReadMore from '../../components/ui/ReadMore'
import StarRating from '../../components/ui/StarRating'
import { ErrorState, EmptyState, PageSkeleton } from '../../components/ui/States'
import ReviewCard from '../../components/catalogue/ReviewCard'
import NotFoundPage from './NotFoundPage'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useSettings } from '../../context/settings'
import { duration, formatDate, formatLongDate, formatTime, lines, peso } from '../../lib/format'
import useTripCart from '../../hooks/useTripCart'
import { MAX_TRIP_TOURS, addToTrip, tripItemFrom } from '../../lib/tripCart'
import { approxPrices } from '../../lib/currency'
import DepartureCalendar from '../../components/booking/DepartureCalendar'
import TourTypePicker from '../../components/booking/TourTypePicker'
import VehiclePicker from '../../components/booking/VehiclePicker'
import { isVan, needsVehicle, offeredTypes, priceFor, priceUnit, resolveType, totalFor, vehicleFor, vehiclesOf } from '../../lib/tourType'

function Section({ title, children, id }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl bg-white px-4 py-5 ring-1 ring-slate-200 sm:p-8">
      <h2 className="mb-3 text-xl font-bold sm:mb-4">{title}</h2>
      {children}
    </section>
  )
}

function Gallery({ tour }) {
  const images = tour.images?.length ? tour.images : tour.coverImageUrl ? [{ id: 'cover', url: tour.coverImageUrl, altText: tour.title }] : []
  const [active, setActive] = useState(0)
  const current = images[active]
  return (
    <div>
      <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-slate-200 sm:aspect-[16/9] lg:aspect-[2/1]">
        <Photo src={current?.url} alt={current?.altText || tour.title} width={1400} variant={tour.id} className="h-full w-full" />
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === active}
              className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg ring-2 ${i === active ? 'ring-accent-500' : 'ring-transparent opacity-70 hover:opacity-100'}`}
            >
              <Photo src={img.url} alt="" width={200} className="h-full w-full" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const TYPE_FIRST = { field: 'type', message: 'Please choose joiners or private first.' }
const COUNT_FIRST = { field: 'count', message: 'Please choose how many travelers first.' }
const VAN_TYPE_FIRST = { field: 'type', message: 'Please choose a shared or private van first.' }
const VAN_COUNT_FIRST = { field: 'count', message: 'Please choose how many passengers first.' }
const VEHICLE_FIRST = { field: 'vehicle', message: 'Please choose a vehicle for your group first.' }

/** Pop-up asking which date to add to the trip (each tour in the trip is one departure). Escape or the backdrop closes it. */
function TripDateDialog({ tour, schedules, trip, onAdd, onClose }) {
  const titleId = useId()
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  const [pickedId, setPickedId] = useState(null)
  const picked = schedules.find((s) => s.id === pickedId)
  const already = picked && trip.some((i) => i.scheduleId === picked.id)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const opener = document.activeElement
    ref.current?.focus()
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-brand-950/60" onClick={onClose} aria-hidden />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="relative max-h-[92vh] w-full max-w-sm overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl outline-none sm:rounded-2xl">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
          <XIcon size={18} aria-hidden />
        </button>
        <h3 id={titleId} className="flex items-center gap-2 pr-8 font-display text-lg font-semibold text-brand-700">
          <CalendarDays size={18} aria-hidden /> Pick a date
        </h3>
        <p className="mt-0.5 text-sm text-slate-600">{tour.title}</p>
        <div className="mt-4">
          {schedules.length > 8 ? (
            <DepartureCalendar schedules={schedules} selectedId={pickedId} onSelect={setPickedId} />
          ) : (
            <ul className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Departure dates">
              {schedules.map((s) => {
                const isSel = s.id === pickedId
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isSel}
                      onClick={() => setPickedId(s.id)}
                      className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${isSel ? 'border-sea-500 bg-sea-50 ring-2 ring-sea-200' : 'border-slate-200 hover:border-sea-300'}`}
                    >
                      <span className="block font-semibold text-brand-700">{formatDate(s.departureDate, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                      {s.departureTime && <span className="block text-xs text-slate-500">Pick-up {formatTime(s.departureTime)}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <p className="mt-3 min-h-5 text-sm font-semibold text-brand-800" aria-live="polite">
          {picked ? `${formatLongDate(picked.departureDate)}${picked.departureTime ? ` · Pick-up from ${formatTime(picked.departureTime)}` : ''}` : <span className="font-normal text-slate-500">Choose a date above.</span>}
        </p>
        {already && <p className="mt-1 text-xs text-slate-600">This date is already in your trip. Adding it again updates the travelers.</p>}
        <button
          type="button"
          disabled={!picked}
          onClick={() => onAdd(picked)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ListPlus size={16} aria-hidden /> Add to my trip
        </button>
      </div>
    </div>
  )
}

/** Price box: joiners or private and the number of travelers. The date is picked in the booking form (or in a pop-up when adding to the trip). */
export function BookingCard({ tour }) {
  const navigate = useNavigate()
  const { settings } = useSettings()
  const schedules = useMemo(() => tour.schedules ?? [], [tour.schedules])
  const [pickingDate, setPickingDate] = useState(false)
  const [added, setAdded] = useState(null)
  const hasDates = schedules.length > 0
  const { state: navState } = useLocation()
  const [wantedType, setWantedType] = useState(null)
  const [showTypeInfo, setShowTypeInfo] = useState(false)
  // Offering both joiners and private: nothing is picked until the guest chooses.
  const offered = offeredTypes(tour)
  // What's still missing before reserving or adding to the trip: { field: 'type' | 'count', message }.
  // Sent back from the booking form (opened without choosing): say so straight away.
  const van = isVan(tour)
  const typeFirst = van ? VAN_TYPE_FIRST : TYPE_FIRST
  const countFirst = van ? VAN_COUNT_FIRST : COUNT_FIRST
  const vehicleOnly = offered.length === 1 && offered[0] === 'PRIVATE' && vehiclesOf(tour).length > 0
  const [ask, setAsk] = useState(() => (navState?.chooseFirst ? (offered.length > 1 ? typeFirst : vehicleOnly ? VEHICLE_FIRST : countFirst) : null))
  const tourType = offered.length > 1 ? (offered.includes(wantedType) ? wantedType : null) : resolveType(tour, null)
  const setType = (t) => {
    setWantedType(t)
    setAsk(null)
    setAdded(null)
  }
  // Private groups pick one of the tour's vehicles, when it lists any.
  const [wantedVehicle, setWantedVehicle] = useState(null)
  const vehicleId = tourType === 'PRIVATE' ? (vehicleFor(tour, wantedVehicle)?.id ?? null) : null
  const showVehicles = tourType === 'PRIVATE' && vehiclesOf(tour).length > 0
  const setVehicle = (id) => {
    setWantedVehicle(id)
    if (ask?.field === 'vehicle') setAsk(null)
    setAdded(null)
  }
  // Travelers start at 0 so nobody adds a tour for 1 by accident; "+" from 0 jumps to the minimum.
  const minTravelers = Math.max(1, tour.minTravelers ?? 1)
  const maxTravelers = Math.max(minTravelers, Math.min(tour.maxTravelersPerBooking ?? 50, 50))
  const [count, setCountState] = useState(0)
  const setCount = (n) => {
    setCountState(n < minTravelers ? (n > count ? minTravelers : 0) : Math.min(maxTravelers, n))
    if (ask?.field === 'count') setAsk(null)
    setAdded(null)
  }
  // Before a choice: the lowest price on offer ("from").
  const shownType = tourType ?? [...offered].sort((a, b) => Number(priceFor(tour, null, a)) - Number(priceFor(tour, null, b)))[0] ?? 'JOINERS'
  const price = priceFor(tour, null, shownType, vehicleId)
  const unit = priceUnit(tour, shownType)
  const wholeVan = unit !== 'person'
  const vehicleMissing = needsVehicle(tour, tourType, vehicleId)
  const trip = useTripCart()
  const tripFull = trip.length >= MAX_TRIP_TOURS
  /** Both buttons need joiners/private (when there's a choice) and the number of travelers. */
  const ready = () => {
    if (!tourType) setAsk(typeFirst)
    else if (vehicleMissing) setAsk(VEHICLE_FIRST)
    else if (!count) setAsk(countFirst)
    return Boolean(tourType && !vehicleMissing && count)
  }
  const addDate = (schedule) => {
    if (addToTrip(tripItemFrom(tour, schedule, count, tourType, vehicleId))) setAdded(schedule)
    setPickingDate(false)
  }
  const reserve = () => {
    if (ready()) navigate(`/book/${tour.slug}?type=${tourType}${vehicleId ? `&vehicle=${encodeURIComponent(vehicleId)}` : ''}&travelers=${count}`)
  }
  const askFor = (field) =>
    ask?.field === field && (
      <p className="mt-2 text-sm font-medium text-rose-700" role="alert">
        {ask.message}
      </p>
    )

  return (
    <div className="rounded-2xl bg-white p-4 shadow-lg ring-1 ring-slate-200 sm:p-5">
      {offered.length < 2 && (
        <div className="mb-3">
          <TourTypePicker tour={tour} schedule={null} value={tourType} onChange={setType} compact />
        </div>
      )}
      <p className="text-sm text-slate-600">
        {wholeVan ? `Price for the whole ${unit}` : 'Price per person'}
        {(!tourType || (vehicleMissing && vehiclesOf(tour).length > 1)) && ', from'}
      </p>
      <p className="font-display text-2xl font-bold text-brand-700">{peso(price)}</p>
      {approxPrices(price, settings?.company?.exchangeRates).length > 0 && (
        <p className="mt-0.5 text-xs text-slate-500">
          About {approxPrices(price, settings.company.exchangeRates).map((p) => p.label).join(' · ')} <span className="text-slate-400">(estimate; you pay in pesos)</span>
        </p>
      )}
      {tour.rating?.count > 0 && (
        <a href="#reviews" className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-brand-700">
          <StarRating value={tour.rating.average} count={tour.rating.count} />
        </a>
      )}

      {!hasDates && <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No open departure dates right now. Please contact us for upcoming schedules.</p>}

      {offered.length > 1 && (
        <fieldset className="mt-4">
          <legend className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-brand-700">
            {van ? 'Shared or private van?' : 'Joiners or private?'} <span className="font-normal text-slate-500">Choose one</span>
            <button
              type="button"
              onClick={() => setShowTypeInfo((v) => !v)}
              aria-expanded={showTypeInfo}
              aria-controls="tour-type-info"
              aria-label={van ? 'What do shared and private van mean?' : 'What do joiners and private mean?'}
              title={van ? 'What do shared and private van mean?' : 'What do joiners and private mean?'}
              className="-m-1 rounded-full p-1 text-sea-600 transition hover:bg-sea-50 hover:text-sea-800"
            >
              <Info size={16} aria-hidden />
            </button>
          </legend>
          {showTypeInfo &&
            (van ? (
              <div id="tour-type-info" className="mb-2 space-y-1.5 rounded-lg bg-sea-50 p-3 text-xs leading-relaxed text-slate-700">
                <p>
                  <strong className="text-brand-700">Shared van:</strong> you get seats in a van with other passengers going the same way. You pay
                  per person.
                </p>
                <p>
                  <strong className="text-brand-700">Private van:</strong> the whole {vehiclesOf(tour).length > 0 ? 'vehicle' : 'van'} is just for your group.{' '}
                  {vehiclesOf(tour).length > 0 ? 'You choose the vehicle and pay one price for it' : 'One price for the van'}, whatever the number of passengers.
                </p>
              </div>
            ) : (
              <div id="tour-type-info" className="mb-2 space-y-1.5 rounded-lg bg-sea-50 p-3 text-xs leading-relaxed text-slate-700">
                <p>
                  <strong className="text-brand-700">Joiners (shared tour):</strong> you join other travelers on the same date and share the van or boat
                  with them. The lower price per person.
                </p>
                <p>
                  <strong className="text-brand-700">Private tour:</strong> only your group, with your own vehicle or boat.{' '}
                  {vehiclesOf(tour).length > 0 ? 'You choose the vehicle and pay one price for all of it, whatever your group size.' : 'A higher price per person, with more privacy.'}
                </p>
              </div>
            ))}
          <TourTypePicker tour={tour} schedule={null} value={tourType} onChange={setType} compact invalid={ask?.field === 'type'} />
          {askFor('type')}
        </fieldset>
      )}

      {showVehicles && (
        <fieldset className="mt-4">
          <legend className="mb-1.5 text-sm font-semibold text-brand-700">
            Which vehicle? <span className="font-normal text-slate-500">Choose one</span>
          </legend>
          <VehiclePicker tour={tour} value={vehicleId} onChange={setVehicle} invalid={ask?.field === 'vehicle'} />
          {askFor('vehicle')}
        </fieldset>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-brand-700">
          <Users size={16} aria-hidden /> {van ? 'Passengers' : 'Travelers'}
        </p>
        <div className="flex items-center gap-2" role="group" aria-label={van ? 'Number of passengers' : 'Number of travelers'}>
          <button type="button" onClick={() => setCount(count - 1)} disabled={count === 0} aria-label="One traveler fewer" className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-brand-700 hover:bg-slate-50 disabled:opacity-40">
            <Minus size={16} aria-hidden />
          </button>
          <span className="w-8 text-center text-base font-semibold tabular-nums text-brand-800" aria-live="polite">
            {count}
          </span>
          <button type="button" onClick={() => setCount(count + 1)} disabled={count >= maxTravelers} aria-label="One more traveler" className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-brand-700 hover:bg-slate-50 disabled:opacity-40">
            <Plus size={16} aria-hidden />
          </button>
        </div>
      </div>
      {count > 0 && tourType && !vehicleMissing && (
        <p className="mt-1 text-right text-sm text-slate-600">
          {wholeVan ? (
            <>
              {count} {count === 1 ? (van ? 'passenger' : 'traveler') : van ? 'passengers' : 'travelers'} · whole {unit} <strong className="text-brand-700">{peso(totalFor(tour, null, tourType, count, vehicleId))}</strong>
            </>
          ) : (
            <>
              {count} × {peso(price)} = <strong className="text-brand-700">{peso(totalFor(tour, null, tourType, count, vehicleId))}</strong>
            </>
          )}
        </p>
      )}
      {askFor('count')}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!hasDates}
          onClick={reserve}
          className="rounded-lg bg-accent-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Reserve now
        </button>
        <button
          type="button"
          disabled={!hasDates || tripFull}
          onClick={() => ready() && setPickingDate(true)}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ListPlus size={16} aria-hidden /> Add to my trip
        </button>
      </div>
      {hasDates && <p className="mt-2 text-center text-xs text-slate-500">You choose the date on the next step.</p>}
      {added && (
        <p className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sea-50 px-3 py-2 text-sm text-sea-900" role="status">
          <span className="flex items-center gap-1.5">
            <Check size={16} aria-hidden /> Added for {formatDate(added.departureDate, { month: 'short', day: 'numeric' })}
          </span>
          <Link to="/trip" className="font-semibold text-brand-700 hover:underline">
            View my trip ({trip.length})
          </Link>
        </p>
      )}
      {pickingDate && <TripDateDialog tour={tour} schedules={schedules} trip={trip} onAdd={addDate} onClose={() => setPickingDate(false)} />}
      <ul className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-[13px] text-slate-600">
        <li className="flex items-start gap-2">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-sea-600" aria-hidden /> Nothing to pay now: a 50% deposit once we accept, the rest in person on the tour day
        </li>
        {tour.cancellationCutoffDays > 0 && (
          <li className="flex items-start gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-sea-600" aria-hidden /> Cancel online up to {tour.cancellationCutoffDays} day{tour.cancellationCutoffDays === 1 ? '' : 's'} before
          </li>
        )}
        <li className="flex items-start gap-2">
          <Check size={16} className="mt-0.5 shrink-0 text-sea-600" aria-hidden /> Hotel pick-up: tell us where to meet you
        </li>
      </ul>
      <p className="mt-2 text-center text-xs text-slate-600">{tripFull ? `Your trip already has ${MAX_TRIP_TOURS} tours. Reserve them, or remove one, to add another.` : 'Planning more than one tour? Add each to your trip and reserve them together.'}</p>
    </div>
  )
}

export default function TourDetailPage() {
  const { slug } = useParams()
  const { data: tour, loading, error, reload } = useApi(`/tours/${encodeURIComponent(slug)}`)
  usePageTitle(tour?.title)

  if (loading) return <PageSkeleton />
  if (error?.status === 404) return <NotFoundPage what="tour" />
  if (error) {
    return (
      <Container className="py-20">
        <ErrorState error={error} onRetry={reload} />
      </Container>
    )
  }

  const requirements = lines(tour.travelRequirements)
  const bring = lines(tour.whatToBring)

  return (
    <div className="pb-10 sm:pb-16">
      <Container className="pt-6">
        <Link to={isVan(tour) ? '/vans' : '/tours'} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-sea-600">
          <ChevronLeft size={16} aria-hidden /> {isVan(tour) ? 'All van transfers' : 'All tours'}
        </Link>
      </Container>

      <Container className="mt-4">
        <div className="mb-5">
          {isVan(tour) ? (
            <p className="text-sm font-semibold uppercase tracking-wide text-sea-600">Van transfer</p>
          ) : (
            tour.category && <p className="text-sm font-semibold uppercase tracking-wide text-sea-600">{tour.category.name}</p>
          )}
          <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl lg:text-[2rem]">{tour.title}</h1>
          <ul className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            {tour.destination && (
              <li className="flex items-center gap-1">
                <MapPin size={16} className="text-sea-600" aria-hidden />
                {isVan(tour) && tour.routeFrom && <span>{tour.routeFrom} →</span>}
                <Link to={`/destinations/${tour.destination.slug}`} className="hover:underline">
                  {tour.destination.name}
                </Link>
              </li>
            )}
            {isVan(tour) ? (
              tour.travelTime && (
                <li className="flex items-center gap-1">
                  <Clock size={16} className="text-sea-600" aria-hidden /> {tour.travelTime}
                </li>
              )
            ) : (
              <li className="flex items-center gap-1">
                <Clock size={16} className="text-sea-600" aria-hidden /> {duration(tour.durationDays, tour.durationNights)}
              </li>
            )}
            {tour.rating?.count > 0 && (
              <li>
                <StarRating value={tour.rating.average} count={tour.rating.count} />
              </li>
            )}
          </ul>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4 sm:space-y-6">
            <Gallery tour={tour} />

            <Section title="Overview">
              {tour.shortDescription && <p className="mb-3 font-medium text-brand-700 sm:text-lg">{tour.shortDescription}</p>}
              {tour.description && (
                <ReadMore lines={4} className="whitespace-pre-line text-slate-600" about={tour.title}>
                  {tour.description}
                </ReadMore>
              )}
              {tour.meetingPoint && (
                <p className="mt-4 flex items-start gap-2 rounded-lg bg-sea-50 p-3 text-sm text-sea-900">
                  <MapPin size={16} className="mt-0.5 shrink-0" aria-hidden /> <span><strong>Meeting point:</strong> {tour.meetingPoint}</span>
                </p>
              )}
            </Section>

            {/* Booking card sits here on small screens so it is reachable without scrolling to the end. */}
            <div className="lg:hidden">
              <BookingCard tour={tour} />
            </div>

            {(tour.inclusions?.length > 0 || tour.exclusions?.length > 0) && (
              <Section title="What's included">
                <div className="grid gap-6 sm:grid-cols-2">
                  {tour.inclusions?.length > 0 && (
                    <div>
                      <MoreList items={tour.inclusions} limit={6} noun="inclusions" className="space-y-2" itemClass="flex items-start gap-2 text-slate-700">
                        {(i) => (
                          <>
                            <Check size={18} className="mt-0.5 shrink-0 text-sea-600" aria-hidden /> {i}
                          </>
                        )}
                      </MoreList>
                    </div>
                  )}
                  {tour.exclusions?.length > 0 && (
                    <div>
                      <p className="mb-2 text-sm font-semibold text-slate-500">Not included</p>
                      <ul className="space-y-2">
                        {tour.exclusions.map((i) => (
                          <li key={i} className="flex items-start gap-2 text-slate-600">
                            <XIcon size={18} className="mt-0.5 shrink-0 text-rose-600" aria-hidden /> {i}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </Section>
            )}

            {tour.itinerary?.length > 0 && (
              <Section title="Itinerary">
                {tour.itinerary.some((d) => d.time) && <p className="-mt-2 mb-5 text-sm text-slate-500">Times are approximate and can change with the weather and the tides.</p>}
                <MoreList as="ol" items={tour.itinerary} limit={4} noun={tour.durationDays > 1 ? 'days' : 'stops'} className="relative space-y-4 border-l-2 border-sea-200 pl-6 sm:space-y-6" itemClass="relative">
                  {(d) => (
                    <>
                      <span className="absolute -left-[33px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-sea-400 ring-4 ring-white" aria-hidden />
                      {d.time ? (
                        <p className="text-sm font-semibold tracking-wide text-sea-700">{formatTime(d.time)}</p>
                      ) : (
                        tour.durationDays > 1 && <p className="text-sm font-semibold uppercase tracking-wide text-sea-700">Day {d.dayNumber}</p>
                      )}
                      <p className="font-display font-semibold text-brand-700">{d.title}</p>
                      {d.description && (
                        <ReadMore lines={3} className="mt-1 text-slate-600" about={d.title}>
                          {d.description}
                        </ReadMore>
                      )}
                      {(d.meals || d.accommodation) && (
                        <p className="mt-2 text-sm text-slate-500">
                          {d.meals && <>Meals: {d.meals}</>}
                          {d.meals && d.accommodation && ' · '}
                          {d.accommodation && <>Stay: {d.accommodation}</>}
                        </p>
                      )}
                    </>
                  )}
                </MoreList>
              </Section>
            )}

            {requirements.length > 0 && (
              <Section title="Travel requirements">
                {/* Never shortened: guests must see these before they travel. */}
                <ul className="space-y-2 max-sm:text-sm">
                  {requirements.map((r) => (
                    <li key={r} className="flex items-start gap-2 text-slate-700">
                      <Info size={18} className="mt-0.5 shrink-0 text-brand-500" aria-hidden /> {r}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {bring.length > 0 && (
              <Section title="What to bring">
                <MoreList items={bring} limit={5} className="grid gap-2 sm:grid-cols-2" itemClass="flex items-start gap-2 text-slate-700">
                  {(r) => (
                    <>
                      <Backpack size={18} className="mt-0.5 shrink-0 text-sea-600" aria-hidden /> {r}
                    </>
                  )}
                </MoreList>
              </Section>
            )}

            {tour.faqs?.length > 0 && (
              <Section title="Questions travelers ask">
                <div className="divide-y divide-slate-100">
                  {tour.faqs.map((f) => (
                    <details key={f.question} className="group py-3">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-brand-700 [&::-webkit-details-marker]:hidden">
                        {f.question}
                        <ChevronDown size={18} className="shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden />
                      </summary>
                      <p className="mt-2 whitespace-pre-line text-slate-600">{f.answer}</p>
                    </details>
                  ))}
                </div>
              </Section>
            )}

            {/* The full cancellation and refund policy is shown in the booking form (review step), so not repeated here. */}
            <Section title="Reviews" id="reviews">
              {tour.reviews?.length ? (
                <MoreList items={tour.reviews} limit={3} noun="reviews" className="grid gap-3 sm:gap-4 md:grid-cols-2">
                  {(r) => <ReviewCard review={r} />}
                </MoreList>
              ) : (
                <EmptyState title="No reviews yet" className="border-0 p-2 sm:p-6">
                  Guests can leave a review after their tour.
                </EmptyState>
              )}
            </Section>
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-24">
              <BookingCard tour={tour} />
            </div>
          </aside>
        </div>
      </Container>
    </div>
  )
}
