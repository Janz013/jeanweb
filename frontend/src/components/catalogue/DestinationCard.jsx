import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import PhotoCycle from '../ui/PhotoCycle'

export default function DestinationCard({ destination, index = 0 }) {
  const count = destination.packageCount ?? 0
  return (
    <Link
      to={`/destinations/${destination.slug}`}
      className="group relative block aspect-[16/10] overflow-hidden sm:aspect-[4/3] rounded-2xl shadow-sm ring-1 ring-slate-200"
    >
      {/* The cover, then this destination's own photos and its tours' photos, slowly changing (cards take turns) */}
      <PhotoCycle
        photos={[destination.coverImageUrl, ...(destination.images ?? []).map((im) => im.url), ...(destination.tourPhotos ?? [])]}
        variant={index + 1}
        width={720}
        offset={index * 1700}
        className="absolute inset-0 h-full w-full transition duration-500 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-brand-950/90 via-brand-900/30 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-sea-300">{destination.city || destination.region}</p>
        <h3 className="mt-0.5 text-xl font-bold text-white">{destination.name}</h3>
        {destination.shortDescription && <p className="mt-1 line-clamp-2 text-sm text-brand-100">{destination.shortDescription}</p>}
        <p className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-white">
          {count} {count === 1 ? 'tour' : 'tours'} <ArrowRight size={16} className="transition group-hover:translate-x-1" aria-hidden />
        </p>
      </div>
    </Link>
  )
}
