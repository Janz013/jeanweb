import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Clock, MapPin } from 'lucide-react'
import Photo from '../ui/Photo'
import StarRating from '../ui/StarRating'
import { duration, formatDate, formatTime, peso } from '../../lib/format'
import { isVan, offeredTypes, packagePath, priceFor, priceUnit, tourTypeLabel, vehiclesOf } from '../../lib/tourType'

export default function TourCard({ tour, index = 0 }) {
  const van = isVan(tour)
  const href = packagePath(tour)
  // One price per type the tour offers: joiners (shared) and/or private, each with what it is for.
  // Private with several vehicles: the cheapest, "from".
  const prices = offeredTypes(tour).map((type) => ({ type, amount: priceFor(tour, null, type), unit: priceUnit(tour, type), from: type === 'PRIVATE' && vehiclesOf(tour).length > 1 }))
  return (
    <article className="group flex flex-col rounded-[1.75rem] bg-white p-2.5 shadow-md shadow-brand-900/5 ring-1 ring-brand-100 transition hover:-translate-y-1 hover:shadow-xl hover:shadow-brand-900/10">
      <Link to={href} className="relative block aspect-[4/3] overflow-hidden rounded-[1.25rem]" tabIndex={-1} aria-hidden>
        <Photo src={tour.coverImageUrl} alt="" variant={index} width={640} className="h-full w-full transition duration-500 group-hover:scale-105" />
        {tour.isFeatured && (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-accent-600 px-2.5 py-0.5 text-xs font-semibold text-white shadow">Featured</span>
        )}
      </Link>
      <div className="flex flex-1 flex-col px-2 pb-1.5 pt-3 sm:px-2.5 sm:pt-4">
        {tour.destination && (
          <p className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-sea-600">
            <MapPin size={12} aria-hidden /> {van && tour.routeFrom ? `${tour.routeFrom} → ${tour.destination.name}` : tour.destination.name}
          </p>
        )}
        <h3 className="text-lg font-bold leading-snug sm:text-xl">
          <Link to={href} className="hover:text-sea-600 focus-visible:underline">
            {tour.title}
          </Link>
        </h3>
        {tour.rating?.count > 0 && <StarRating value={tour.rating.average} count={tour.rating.count} size={12} className="mt-1" />}
        <p className="mt-1 line-clamp-2 text-[13px] text-slate-600 sm:mt-1.5 sm:text-sm">{tour.shortDescription}</p>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 sm:mt-3">
          <li className="flex items-center gap-1">
            <Clock size={13} aria-hidden /> {van ? tour.travelTime || 'Van transfer' : duration(tour.durationDays, tour.durationNights)}
          </li>
          <li className="flex items-center gap-1">
            <CalendarDays size={13} aria-hidden />
            {tour.nextDeparture ? `Next: ${formatDate(tour.nextDeparture, { month: 'short', day: 'numeric' })}` : 'No open dates'}
          </li>
        </ul>
        {/* Vans run several trips a day: every time it leaves that day. */}
        {van && tour.departureTimes?.length > 0 && (
          <div className="mt-2" data-testid="departure-times">
            <p className="text-[11px] font-medium text-slate-500">{tour.departureTimes.length === 1 ? 'Departure time' : 'Departure times'}</p>
            <ul className="mt-1 flex flex-wrap gap-1">
              {tour.departureTimes.map((t) => (
                <li key={t} className="rounded-md bg-sea-50 px-1.5 py-0.5 text-xs font-medium tabular-nums text-sea-800 ring-1 ring-sea-100">
                  {formatTime(t)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* The button moves under the price when a long price leaves no room beside it. */}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-2 border-t border-slate-100 pt-2.5 sm:pt-3">
          {/* Label and price in two columns, so two prices line up. */}
          <dl className="grid min-w-0 grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-0.5" data-testid="card-prices">
            {prices.map((p) => (
              <Fragment key={p.type}>
                <dt className="text-[11px] text-slate-500">{tourTypeLabel(p.type, { van })}</dt>
                <dd className={`whitespace-nowrap font-display font-bold text-brand-700 ${prices.length > 1 ? 'text-[15px] sm:text-base' : 'text-base sm:text-lg'}`}>
                  {p.from && <span className="font-sans text-xs font-normal text-slate-500">from </span>}
                  {peso(p.amount)}
                  <span className="font-sans text-xs font-normal text-slate-500"> / {p.unit}</span>
                </dd>
              </Fragment>
            ))}
          </dl>
          <Link
            to={href}
            className="ml-auto shrink-0 rounded-full bg-accent-600 px-3 py-1.5 text-[13px] font-semibold text-white transition hover:bg-accent-700 sm:px-4 sm:text-sm"
            aria-label={`View ${tour.title}`}
          >
            {van ? 'View trip' : 'View tour'}
          </Link>
        </div>
      </div>
    </article>
  )
}
