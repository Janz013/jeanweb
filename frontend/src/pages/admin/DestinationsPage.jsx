import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { AdminHeader, Badge, BtnLink, Panel, Table, NoResults } from '../../components/admin/ui'
import SearchBox from '../../components/admin/SearchBox'
import FilterSelect from '../../components/admin/FilterSelect'
import FilterBar from '../../components/admin/FilterBar'
import Photo from '../../components/ui/Photo'
import Pagination from '../../components/ui/Pagination'
import { ErrorState, Loading } from '../../components/ui/States'
import { CATALOGUE_STATUSES, STATUS_TONE, titleCase } from '../../lib/adminStatus'

export default function DestinationsPage() {
  usePageTitle('Destinations')
  const [filters, setFilters] = useUrlFilters(['q', 'status'])
  const { data, meta, loading, error, reload } = useApi('/admin/destinations', { limit: 20, ...filters })
  return (
    <>
      <AdminHeader
        title="Destinations"
        subtitle="Places your tours go. Active destinations appear on the website."
        actions={
          <BtnLink to="/admin/destinations/new">
            <Plus size={16} aria-hidden /> New destination
          </BtnLink>
        }
      />
      <Panel padded={false}>
        <FilterBar
          search={<SearchBox value={filters.q ?? ''} onChange={(q) => setFilters({ q })} placeholder="Search by name" label="Search destinations" />}
          activeCount={filters.status ? 1 : 0}
          onClear={() => setFilters({ status: '' })}
        >
          <FilterSelect label="Status" value={filters.status} onChange={(status) => setFilters({ status })} options={CATALOGUE_STATUSES} />
        </FilterBar>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table caption="Destinations" head={['Destination', 'Location', { label: 'Tours', className: 'text-right' }, 'Status']} empty={data?.length === 0 && <NoResults>No destinations match these filters.</NoResults>}>
            {data?.map((d) => (
              <tr key={d.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link to={`/admin/destinations/${d.id}`} className="flex items-center gap-3">
                    <span className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      <Photo src={d.coverImageUrl} alt="" width={160} variant={d.id} className="h-full w-full" />
                    </span>
                    <span>
                      <span className="block font-semibold text-brand-700 hover:underline">{d.name}</span>
                      {d.isFeatured && <Badge tone="brand">Featured</Badge>}
                    </span>
                  </Link>
                </td>
                <td className="rt-two px-4 py-3 text-slate-700">{[d.city, d.region, d.country].filter(Boolean).join(', ')}</td>
                <td className="rt-third px-4 py-3 text-right tabular-nums">
                  <Link to={`/admin/tours?destinationId=${d.id}`} className="text-sea-700 hover:underline">
                    {d.packageCount}
                  </Link>
                </td>
                <td className="rt-corner px-4 py-3">
                  <Badge tone={STATUS_TONE[d.status]}>{titleCase(d.status)}</Badge>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Pagination page={meta?.page ?? 1} totalPages={meta?.totalPages} onChange={(page) => setFilters({ page })} />
    </>
  )
}
