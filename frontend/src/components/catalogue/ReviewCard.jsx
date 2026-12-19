import { Quote } from 'lucide-react'
import StarRating from '../ui/StarRating'
import { useSettings } from '../../context/settings'
import { brandShort } from '../../lib/brand'

export default function ReviewCard({ review }) {
  const { settings } = useSettings()
  return (
    <figure className="flex h-full flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
      <Quote className="mb-3 text-sea-400" aria-hidden />
      <StarRating value={review.rating} size={14} />
      {review.title && <p className="mt-2 font-semibold text-brand-700">{review.title}</p>}
      {review.comment && <blockquote className="mt-2 flex-1 text-slate-600">“{review.comment}”</blockquote>}
      <figcaption className="mt-4 text-sm">
        <span className="font-semibold text-brand-700">{review.reviewerName}</span>
        {review.tourPackage && <span className="text-slate-500"> · {review.tourPackage.title}</span>}
      </figcaption>
      {review.adminReply && (
        <p className="mt-3 rounded-lg bg-sea-50 p-3 text-sm text-sea-800">
          <span className="font-semibold">{brandShort(settings)}:</span> {review.adminReply}
        </p>
      )}
    </figure>
  )
}
