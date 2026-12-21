import { Link } from 'react-router-dom'
import { CalendarDays, Clock, MapPin } from 'lucide-react'
import Photo from '../ui/Photo'
import StarRating from '../ui/StarRating'
import { duration, formatDate, peso } from '../../lib/format'
import { isVan, packagePath } from '../../lib/tourType'

export default function TourCard({ tour, index = 0 }) {
  const van = isVan(tour)
  const href = packagePath(tour)
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-lg">
      <Link to={href} className="relative block aspect-[16/9] overflow-hidden" tabIndex={-1} aria-hidden>
        <Photo src={tour.coverImageUrl} alt="" variant={index} width={640} className="h-full w-full transition duration-500 group-hover:scale-105" />
        {tour.isFeatured && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-accent-600 px-2.5 py-0.5 text-xs font-semibold text-white shadow">Featured</span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        {tour.destination && (
          <p className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-sea-600">
            <MapPin size={12} aria-hidden /> {van && tour.routeFrom ? `${tour.routeFrom} → ${tour.destination.name}` : tour.destination.name}
          </p>
        )}
        <h3 className="text-base font-bold leading-snug">
          <Link to={href} className="hover:text-sea-600 focus-visible:underline">
            {tour.title}
          </Link>
        </h3>
        {tour.rating?.count > 0 && <StarRating value={tour.rating.average} count={tour.rating.count} size={12} className="mt-1" />}
        <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">{tour.shortDescription}</p>
        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
          <li className="flex items-center gap-1">
            <Clock size={13} aria-hidden /> {van ? tour.travelTime || 'Van transfer' : duration(tour.durationDays, tour.durationNights)}
          </li>
          <li className="flex items-center gap-1">
            <CalendarDays size={13} aria-hidden />
            {tour.nextDeparture ? `Next: ${formatDate(tour.nextDeparture, { month: 'short', day: 'numeric' })}` : 'No open dates'}
          </li>
        </ul>
        <div className="mt-auto flex items-end justify-between gap-2 border-t border-slate-100 pt-3">
          <p>
            <span className="block text-[11px] text-slate-500">From</span>
            <span className="font-display text-lg font-bold text-brand-700">{peso(tour.price)}</span>
            {/* A private-only van shows the price of the whole van. */}
            <span className="text-xs text-slate-500"> / {van && tour.offersJoiners === false ? 'van' : 'person'}</span>
          </p>
          <Link
            to={href}
            className="shrink-0 rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-brand-800"
            aria-label={`View ${tour.title}`}
          >
            {van ? 'View trip' : 'View tour'}
          </Link>
        </div>
      </div>
    </article>
  )
}
