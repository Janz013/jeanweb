import { AlertTriangle, Loader2, SearchX } from 'lucide-react'

export function Loading({ label = 'Loading…', className = '' }) {
  return (
    <div role="status" className={`flex items-center justify-center gap-2 py-16 text-slate-500 ${className}`}>
      <Loader2 className="animate-spin" size={20} aria-hidden /> {label}
    </div>
  )
}

/** Grey placeholder shaped like a detail page (title, photo, text and a side card) while it loads. */
export function PageSkeleton({ label = 'Loading…' }) {
  const bar = 'animate-pulse rounded-lg bg-slate-200/80'
  return (
    <div role="status" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <span className="sr-only">{label}</span>
      <div className={`${bar} h-4 w-28`} />
      <div className={`${bar} mt-4 h-9 w-2/3 max-w-xl`} />
      <div className={`${bar} mt-3 h-4 w-1/2 max-w-sm`} />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <div className={`${bar} aspect-[16/9] w-full rounded-2xl`} />
          {[92, 100, 84, 70].map((w) => (
            <div key={w} className={`${bar} h-4`} style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className={`${bar} hidden h-80 rounded-2xl lg:block`} />
      </div>
    </div>
  )
}

export function ErrorState({ error, onRetry, className = '' }) {
  return (
    <div role="alert" className={`mx-auto max-w-md rounded-xl border border-accent-200 bg-accent-50 p-6 text-center ${className}`}>
      <AlertTriangle className="mx-auto mb-2 text-accent-700" aria-hidden />
      <p className="font-medium text-accent-800">{error?.message || 'Something went wrong.'}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-3 text-sm font-semibold text-brand-700 underline">
          Try again
        </button>
      )}
    </div>
  )
}

export function EmptyState({ icon: Icon = SearchX, title, children, className = '' }) {
  return (
    <div className={`mx-auto max-w-md rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center ${className}`}>
      <Icon className="mx-auto mb-3 text-slate-400" size={32} aria-hidden />
      <p className="font-display font-semibold text-brand-700">{title}</p>
      {children && <div className="mt-2 text-sm text-slate-600">{children}</div>}
    </div>
  )
}

/** Shimmer blocks shown while a card grid loads. */
export function CardSkeletons({ count = 3 }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="animate-pulse overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
          <div className="aspect-[4/3] bg-slate-200" />
          <div className="space-y-3 p-5">
            <div className="h-4 w-2/3 rounded bg-slate-200" />
            <div className="h-3 w-full rounded bg-slate-100" />
            <div className="h-3 w-5/6 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  )
}
