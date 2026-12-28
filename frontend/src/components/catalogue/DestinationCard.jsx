import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import PhotoCycle from '../ui/PhotoCycle'

export default function DestinationCard({ destination, index = 0 }) {
  const count = destination.packageCount ?? 0
  return (
    <Link
      to={`/destinations/${destination.slug}`}
      className="group block text-center"
    >
      <div className="relative aspect-[4/5] overflow-hidden [border-radius:50%_50%_1.75rem_1.75rem/40%_40%_1.75rem_1.75rem] bg-brand-200 shadow-md shadow-brand-900/10 ring-4 ring-white transition group-hover:shadow-xl">
      {/* The cover, then this destination's own photos and its tours' photos, slowly changing (cards take turns) */}
      <PhotoCycle
        photos={[destination.coverImageUrl, ...(destination.images ?? []).map((im) => im.url), ...(destination.tourPhotos ?? [])]}
        variant={index + 1}
        width={720}
        offset={index * 1700}
        className="absolute inset-0 h-full w-full transition duration-500 group-hover:scale-105"
      />
      </div>
      <div className="px-2 pt-4">
        <p className="text-sm font-medium text-sea-600">{destination.city || destination.region}</p>
        <h3 className="mt-0.5 text-2xl font-bold group-hover:text-sea-600">{destination.name}</h3>
        {destination.shortDescription && <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">{destination.shortDescription}</p>}
        <p className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent-700">
          {count} {count === 1 ? 'tour' : 'tours'} <ArrowRight size={16} className="transition group-hover:translate-x-1" aria-hidden />
        </p>
      </div>
    </Link>
  )
}
