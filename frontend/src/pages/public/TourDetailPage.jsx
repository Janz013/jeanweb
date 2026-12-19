import { useMemo, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { Backpack, CalendarDays, Check, ChevronDown, ChevronLeft, Clock, Info, ListPlus, MapPin, ShieldAlert, ShieldCheck, Users, X as XIcon } from 'lucide-react'
import Container from '../../components/ui/Container'
import Photo from '../../components/ui/Photo'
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

function Section({ title, children, id }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl bg-white p-6 ring-1 ring-slate-200 sm:p-8">
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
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
      <div className="aspect-[16/9] overflow-hidden rounded-2xl bg-slate-200">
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

/** Departure picker + price box. Reserving continues to the booking wizard (Phase 6). */
export function BookingCard({ tour }) {
  const navigate = useNavigate()
  const { settings } = useSettings()
  const schedules = useMemo(() => tour.schedules ?? [], [tour.schedules])
  const [selectedId, setSelectedId] = useState(schedules[0]?.id ?? null)
  const [showAll, setShowAll] = useState(false)
  const selected = schedules.find((s) => s.id === selectedId)
  const visible = showAll ? schedules : schedules.slice(0, 8)
  const trip = useTripCart()
  const inTrip = selected && trip.some((i) => i.scheduleId === selected.id)
  const tripFull = trip.length >= MAX_TRIP_TOURS && !inTrip
  const addSelected = () => {
    addToTrip(tripItemFrom(tour, selected, Math.max(1, tour.minTravelers ?? 1)))
  }

  return (
    <div className="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-slate-200">
      <p className="text-sm text-slate-500">Price per person</p>
      <p className="font-display text-3xl font-bold text-brand-700">{peso(selected?.price ?? tour.price)}</p>
      {approxPrices(selected?.price ?? tour.price, settings?.company?.exchangeRates).length > 0 && (
        <p className="mt-0.5 text-xs text-slate-500">
          About {approxPrices(selected?.price ?? tour.price, settings.company.exchangeRates).map((p) => p.label).join(' · ')} <span className="text-slate-400">(estimate; you pay in pesos)</span>
        </p>
      )}
      {tour.rating?.count > 0 && (
        <a href="#reviews" className="mt-2 inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-brand-700">
          <StarRating value={tour.rating.average} count={tour.rating.count} />
        </a>
      )}

      <div className="mt-5">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand-700">
          <CalendarDays size={16} aria-hidden /> Choose a departure
        </p>
        {schedules.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No open departure dates right now. Please contact us for upcoming schedules.</p>
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Departure dates">
              {visible.map((s) => {
                const isSel = s.id === selectedId
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isSel}
                      onClick={() => setSelectedId(s.id)}
                      className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                        isSel ? 'border-sea-500 bg-sea-50 ring-2 ring-sea-200' : 'border-slate-200 hover:border-sea-300'
                      }`}
                    >
                      <span className="block font-semibold text-brand-700">{formatDate(s.departureDate, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                      {s.departureTime && <span className="block text-xs text-slate-500">Pick-up {formatTime(s.departureTime)}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
            {schedules.length > 8 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm font-semibold text-sea-700 hover:underline">
                {showAll ? 'Show fewer dates' : `Show all ${schedules.length} dates`}
              </button>
            )}
          </>
        )}
      </div>

      {selected && (
        <p className="mt-4 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">
          {formatLongDate(selected.departureDate)}
          {selected.departureTime && ` · Pick-up from ${formatTime(selected.departureTime)}`}
        </p>
      )}

      <button
        type="button"
        disabled={!selected}
        onClick={() => navigate(`/book/${tour.slug}?schedule=${selected.id}`)}
        className="mt-5 w-full rounded-lg bg-accent-600 py-3 font-semibold text-white transition hover:bg-accent-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Reserve now
      </button>
      {inTrip ? (
        <Link to="/trip" className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-sea-300 bg-sea-50 py-2.5 text-sm font-semibold text-sea-800 hover:bg-sea-100">
          <Check size={16} aria-hidden /> In your trip · View my trip ({trip.length})
        </Link>
      ) : (
        <button
          type="button"
          disabled={!selected || tripFull}
          onClick={addSelected}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ListPlus size={16} aria-hidden /> Add to my trip
        </button>
      )}
      <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-sm text-slate-600">
        <li className="flex items-start gap-2">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-sea-600" aria-hidden /> Nothing to pay now: you pay after we confirm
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
      <p className="mt-3 text-center text-xs text-slate-500">{tripFull ? `Your trip already has ${MAX_TRIP_TOURS} tours.` : 'Planning more than one tour? Add each to your trip and reserve them together.'}</p>
    </div>
  )
}

export default function TourDetailPage() {
  const { slug } = useParams()
  const { data: tour, loading, error, reload } = useApi(`/tours/${encodeURIComponent(slug)}`)
  const { settings } = useSettings()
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
  const policy = settings?.cancellation_policy

  return (
    <div className="pb-16">
      <Container className="pt-6">
        <Link to="/tours" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-sea-600">
          <ChevronLeft size={16} aria-hidden /> All tours
        </Link>
      </Container>

      <Container className="mt-4">
        <div className="mb-6">
          {tour.category && <p className="text-sm font-semibold uppercase tracking-wide text-sea-600">{tour.category.name}</p>}
          <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">{tour.title}</h1>
          <ul className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            {tour.destination && (
              <li className="flex items-center gap-1">
                <MapPin size={16} className="text-sea-600" aria-hidden />
                <Link to={`/destinations/${tour.destination.slug}`} className="hover:underline">
                  {tour.destination.name}
                </Link>
              </li>
            )}
            <li className="flex items-center gap-1">
              <Clock size={16} className="text-sea-600" aria-hidden /> {duration(tour.durationDays, tour.durationNights)}
            </li>
            <li className="flex items-center gap-1">
              <Users size={16} className="text-sea-600" aria-hidden /> Up to {tour.maxTravelersPerBooking} guests per booking
            </li>
            {tour.rating?.count > 0 && (
              <li>
                <StarRating value={tour.rating.average} count={tour.rating.count} />
              </li>
            )}
          </ul>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="space-y-6">
            <Gallery tour={tour} />

            <Section title="Overview">
              {tour.shortDescription && <p className="mb-3 text-lg font-medium text-brand-700">{tour.shortDescription}</p>}
              <p className="whitespace-pre-line text-slate-600">{tour.description}</p>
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
                    <ul className="space-y-2">
                      {tour.inclusions.map((i) => (
                        <li key={i} className="flex items-start gap-2 text-slate-700">
                          <Check size={18} className="mt-0.5 shrink-0 text-sea-600" aria-hidden /> {i}
                        </li>
                      ))}
                    </ul>
                  )}
                  {tour.exclusions?.length > 0 && (
                    <div>
                      <p className="mb-2 text-sm font-semibold text-slate-500">Not included</p>
                      <ul className="space-y-2">
                        {tour.exclusions.map((i) => (
                          <li key={i} className="flex items-start gap-2 text-slate-600">
                            <XIcon size={18} className="mt-0.5 shrink-0 text-accent-600" aria-hidden /> {i}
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
                <ol className="relative space-y-6 border-l-2 border-sea-200 pl-6">
                  {tour.itinerary.map((d) => (
                    <li key={d.dayNumber} className="relative">
                      <span className="absolute -left-[33px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-sea-400 ring-4 ring-white" aria-hidden />
                      <p className="text-sm font-semibold uppercase tracking-wide text-sea-700">Day {d.dayNumber}</p>
                      <p className="font-display font-semibold text-brand-700">{d.title}</p>
                      {d.description && <p className="mt-1 text-slate-600">{d.description}</p>}
                      {(d.meals || d.accommodation) && (
                        <p className="mt-2 text-sm text-slate-500">
                          {d.meals && <>Meals: {d.meals}</>}
                          {d.meals && d.accommodation && ' · '}
                          {d.accommodation && <>Stay: {d.accommodation}</>}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              </Section>
            )}

            {requirements.length > 0 && (
              <Section title="Travel requirements">
                <ul className="space-y-2">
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
                <ul className="grid gap-2 sm:grid-cols-2">
                  {bring.map((r) => (
                    <li key={r} className="flex items-start gap-2 text-slate-700">
                      <Backpack size={18} className="mt-0.5 shrink-0 text-sea-600" aria-hidden /> {r}
                    </li>
                  ))}
                </ul>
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

            <Section title="Cancellation policy" id="policy">
              {tour.cancellationCutoffDays > 0 && (
                <p className="mb-3 text-slate-700">
                  You can cancel a reservation online up to {tour.cancellationCutoffDays} day{tour.cancellationCutoffDays === 1 ? '' : 's'} before the departure date.
                </p>
              )}
              {policy && (
                <div className="rounded-xl bg-accent-50 p-4">
                  <p className="flex items-start gap-2 font-semibold text-accent-800">
                    <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden /> {policy.summary}
                  </p>
                  {policy.refundableCases?.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-8 text-sm text-slate-700">
                      {policy.refundableCases.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </Section>

            <Section title="Reviews" id="reviews">
              {tour.reviews?.length ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {tour.reviews.map((r) => (
                    <ReviewCard key={r.id} review={r} />
                  ))}
                </div>
              ) : (
                <EmptyState title="No reviews yet" className="border-0 p-6">
                  Guests can leave a review after their tour.
                </EmptyState>
              )}
            </Section>
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-28">
              <BookingCard tour={tour} />
            </div>
          </aside>
        </div>
      </Container>
    </div>
  )
}
