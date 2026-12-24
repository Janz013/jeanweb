import { Link, useSearchParams } from 'react-router-dom'
import { MessageSquareQuote } from 'lucide-react'
import Container from '../../components/ui/Container'
import PageHeader from '../../components/ui/PageHeader'
import Pagination from '../../components/ui/Pagination'
import Select from '../../components/ui/Select'
import StarRating from '../../components/ui/StarRating'
import { EmptyState, ErrorState, Loading } from '../../components/ui/States'
import ReviewCard from '../../components/catalogue/ReviewCard'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'

/** Reviews from travelers who booked with us: approved by staff before they show here. */
export default function GuestReviewsPage() {
  usePageTitle('Reviews')
  const [sp, setSp] = useSearchParams()
  const tour = sp.get('tour') ?? ''
  const page = Math.max(1, Number(sp.get('page')) || 1)
  const { data, meta, loading, error, reload } = useApi('/reviews', { ...(tour && { tour }), ...(page > 1 && { page }) })
  // The filter list comes from the first unfiltered page so it stays put after choosing a tour.
  const { data: all } = useApi('/reviews', { limit: 1 })
  const tours = all?.tours ?? []
  const reviews = data?.reviews ?? []
  const summary = data?.summary
  const chosen = tours.find((t) => t.slug === tour)

  const go = (next) => {
    const p = new URLSearchParams()
    if (next.tour) p.set('tour', next.tour)
    if (next.page > 1) p.set('page', String(next.page))
    setSp(p)
    window.scrollTo({ top: 0 })
  }

  return (
    <>
      <PageHeader eyebrow="Reviews" title="What our guests say" subtitle="Every review here comes from a traveler who booked and finished a trip with us." />
      <Container className="py-12">
        <div className={`mb-8 flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between ${summary?.count || tours.length > 1 ? 'flex' : 'hidden'}`}>
          <div aria-live="polite">
            {summary?.count ? (
              <>
                <p className="flex items-center gap-3">
                  <span className="text-4xl font-extrabold text-brand-700">{summary.average.toFixed(1)}</span>
                  <StarRating value={summary.average} size={20} />
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {summary.count} {summary.count === 1 ? 'review' : 'reviews'}
                  {chosen && (
                    <>
                      {' '}
                      for <Link to={`/${chosen.kind === 'VAN' ? 'vans' : 'tours'}/${chosen.slug}`} className="font-semibold text-brand-700 underline-offset-2 hover:underline">{chosen.title}</Link>
                    </>
                  )}
                </p>
              </>
            ) : null}
          </div>
          {tours.length > 1 && (
            <label className="block w-full sm:w-72">
              <span className="mb-1 block text-sm font-medium text-slate-700">Show reviews for</span>
              <Select value={tour} onChange={(e) => go({ tour: e.target.value })}>
                <option value="">All tours and van transfers</option>
                {tours.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.title} ({t.count})
                  </option>
                ))}
              </Select>
            </label>
          )}
        </div>

        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading ? (
          <Loading />
        ) : reviews.length ? (
          <>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {reviews.map((r) => (
                <ReviewCard key={r.id} review={r} />
              ))}
            </div>
            <Pagination page={meta?.page ?? page} totalPages={meta?.totalPages} onChange={(p) => go({ tour, page: p })} />
          </>
        ) : (
          <EmptyState icon={MessageSquareQuote} title="No reviews yet">
            {tour ? 'No one has reviewed this trip yet.' : 'Reviews from our travelers will appear here.'}
            <Link to="/tours" className="mt-2 block font-semibold text-brand-700 hover:underline">Browse our tours</Link>
          </EmptyState>
        )}
      </Container>
    </>
  )
}
