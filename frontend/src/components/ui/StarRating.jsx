import { Star } from 'lucide-react'

export default function StarRating({ value = 0, count, size = 16, className = '' }) {
  const rounded = Math.round(value)
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <span className="inline-flex" aria-label={`${value.toFixed ? value.toFixed(1) : value} out of 5 stars`} role="img">
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} size={size} aria-hidden className={n <= rounded ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
        ))}
      </span>
      {count !== undefined && <span className="text-sm text-slate-500">({count})</span>}
    </span>
  )
}
