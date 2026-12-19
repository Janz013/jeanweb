import { Link, useParams } from 'react-router-dom'
import { ChevronLeft, Compass } from 'lucide-react'
import Container from '../../components/ui/Container'
import Photo from '../../components/ui/Photo'
import SectionHeading from '../../components/ui/SectionHeading'
import { EmptyState, ErrorState, PageSkeleton } from '../../components/ui/States'
import TourCard from '../../components/catalogue/TourCard'
import NotFoundPage from './NotFoundPage'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'

export default function DestinationDetailPage() {
  const { slug } = useParams()
  const { data: d, loading, error, reload } = useApi(`/destinations/${encodeURIComponent(slug)}`)
  usePageTitle(d?.name)

  if (loading) return <PageSkeleton />
  if (error?.status === 404) return <NotFoundPage what="destination" />
  if (error) {
    return (
      <Container className="py-20">
        <ErrorState error={error} onRetry={reload} />
      </Container>
    )
  }

  const photos = d.images ?? []
  return (
    <>
      <section className="relative overflow-hidden bg-brand-900">
        <Photo src={d.coverImageUrl} alt="" width={1600} variant={d.id + 1} className="absolute inset-0 h-full w-full opacity-70" />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-950/90 via-brand-900/40 to-brand-900/20" />
        <Container className="relative pb-12 pt-6 sm:pb-16">
          <Link to="/destinations" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-100 hover:text-white">
            <ChevronLeft size={16} aria-hidden /> All destinations
          </Link>
          <div className="pt-24 sm:pt-32">
            <p className="text-sm font-semibold uppercase tracking-wider text-sea-300">{[d.city, d.country].filter(Boolean).join(' · ')}</p>
            <h1 className="mt-1 text-4xl font-extrabold text-white sm:text-5xl">{d.name}</h1>
            {d.shortDescription && <p className="mt-3 max-w-2xl text-lg text-brand-100">{d.shortDescription}</p>}
          </div>
        </Container>
      </section>

      <Container className="py-12">
        {d.description && <p className="max-w-3xl whitespace-pre-line text-lg text-slate-600">{d.description}</p>}

        {photos.length > 0 && (
          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
            {photos.slice(0, 8).map((p) => (
              <figure key={p.id} className="aspect-square overflow-hidden rounded-xl">
                <Photo src={p.url} alt={p.altText || p.caption || d.name} width={500} className="h-full w-full" />
              </figure>
            ))}
          </div>
        )}

        <div className="mt-14">
          <SectionHeading eyebrow="Tours" title={`Tours in ${d.name}`} />
          {d.packages?.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {d.packages.map((t, i) => (
                <TourCard key={t.id} tour={t} index={i} />
              ))}
            </div>
          ) : (
            <EmptyState icon={Compass} title="No tours here yet">
              <Link to="/tours" className="font-semibold text-brand-700 underline">
                See all tours
              </Link>
            </EmptyState>
          )}
        </div>
      </Container>
    </>
  )
}
