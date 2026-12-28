import { useSearchParams } from 'react-router-dom'
import { MapPinned } from 'lucide-react'
import Container from '../../components/ui/Container'
import PageHeader from '../../components/ui/PageHeader'
import Pagination from '../../components/ui/Pagination'
import { CardSkeletons, EmptyState, ErrorState } from '../../components/ui/States'
import DestinationCard from '../../components/catalogue/DestinationCard'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'

export default function DestinationsPage() {
  usePageTitle('Destinations')
  const [sp, setSp] = useSearchParams()
  const page = Math.max(1, Math.floor(Number(sp.get('page')) || 1))
  const { data, meta, loading, error, reload } = useApi('/destinations', { page, limit: 12 })

  return (
    <>
      <PageHeader eyebrow="Destinations" title="Explore Palawan" subtitle="Where our tours take you, from the Underground River to the city and its islands." />
      <Container className="py-6 sm:py-12">
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading ? (
          <CardSkeletons />
        ) : data?.length ? (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {data.map((d, i) => (
                <DestinationCard key={d.id} destination={d} index={i} />
              ))}
            </div>
            <Pagination page={meta.page} totalPages={meta.totalPages} onChange={(p) => setSp(p > 1 ? { page: String(p) } : {})} />
          </>
        ) : (
          <EmptyState icon={MapPinned} title="No destinations yet">
            Check back soon.
          </EmptyState>
        )}
      </Container>
    </>
  )
}
