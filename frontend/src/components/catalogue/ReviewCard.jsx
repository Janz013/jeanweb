import { AGENCY_NAME } from '../../lib/brand'
import { Quote } from 'lucide-react'
import ReadMore from '../ui/ReadMore'
import StarRating from '../ui/StarRating'

export default function ReviewCard({ review }) {
  return (
    <figure className="flex h-full flex-col rounded-[1.75rem] rounded-tl-none bg-brand-50 p-5 ring-1 ring-brand-100 sm:p-7">
      <Quote className="mb-3 text-sea-400 max-sm:hidden" aria-hidden />
      <StarRating value={review.rating} size={14} />
      {review.title && <p className="mt-2 font-semibold text-brand-700">{review.title}</p>}
      {review.comment && (
        <div className="mt-2 flex-1">
          <ReadMore as="blockquote" lines={4} className="text-slate-600" about={`${review.reviewerName}'s review`}>
            “{review.comment}”
          </ReadMore>
        </div>
      )}
      <figcaption className="mt-3 text-sm sm:mt-4">
        <span className="font-semibold text-brand-700">{review.reviewerName}</span>
        {review.tourPackage && <span className="text-slate-500"> · {review.tourPackage.title}</span>}
      </figcaption>
      {review.adminReply && (
        <p className="mt-3 rounded-lg bg-white p-3 text-sm text-sea-800">
          <span className="font-semibold">{AGENCY_NAME}:</span> {review.adminReply}
        </p>
      )}
    </figure>
  )
}
