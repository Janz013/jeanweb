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
import { duration, peso } from '../../lib/format'

/** Tour packages, or (kind="VAN") van transfers: the same records, listed apart. */
export default function ToursPage({ kind = 'TOUR' }) {
  const van = kind === 'VAN'
  const base = van ? '/admin/vans' : '/admin/tours'
  usePageTitle(van ? 'Van transfers' : 'Tour packages')
  const [filters, setFilters] = useUrlFilters(['q', 'status', 'destinationId', 'categoryId'])
  const { data: destinations } = useApi('/admin/destinations', { limit: 100 })
  const { data: categories } = useApi(van ? null : '/admin/categories')
  const { data, meta, loading, error, reload } = useApi('/admin/tours', { limit: 20, kind, ...filters, ...(van && { categoryId: undefined }) })
  const filterKeys = van ? ['status', 'destinationId'] : ['status', 'destinationId', 'categoryId']

  return (
    <>
      <AdminHeader
        title={van ? 'Van transfers' : 'Tour packages'}
        subtitle={
          van
            ? 'Shared and private van trips, shown on the Van Transfers page. Inactive ones are hidden; archived ones keep their booking history.'
            : 'Active tours appear on the website. Inactive ones are hidden; archived ones keep their booking history.'
        }
        actions={
          <BtnLink to={`${base}/new`}>
            <Plus size={16} aria-hidden /> {van ? 'New van transfer' : 'New tour'}
          </BtnLink>
        }
      />
      <Panel padded={false}>
        <FilterBar
          search={<SearchBox value={filters.q ?? ''} onChange={(q) => setFilters({ q })} placeholder="Search by title" label={van ? 'Search van transfers' : 'Search tours'} />}
          activeCount={filterKeys.filter((k) => filters[k]).length}
          onClear={() => setFilters({ status: '', destinationId: '', categoryId: '' })}
        >
          <FilterSelect label="Status" value={filters.status} onChange={(status) => setFilters({ status })} options={CATALOGUE_STATUSES} />
          <FilterSelect label={van ? 'Going to' : 'Destination'} value={filters.destinationId} onChange={(destinationId) => setFilters({ destinationId })} options={(destinations ?? []).map((d) => ({ value: String(d.id), label: d.name }))} />
          {!van && <FilterSelect label="Category" value={filters.categoryId} onChange={(categoryId) => setFilters({ categoryId })} options={(categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))} />}
        </FilterBar>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table
            caption={van ? 'Van transfers' : 'Tour packages'}
            head={[van ? 'Van transfer' : 'Tour', van ? 'Route' : 'Destination', van ? 'Travel time' : 'Length', { label: 'Price', className: 'text-right' }, { label: 'Departures', className: 'text-right' }, { label: 'Reservations', className: 'text-right' }, 'Status']}
            empty={data?.length === 0 && <NoResults>{van ? 'No van transfers yet, or none match these filters.' : 'No tours match these filters.'}</NoResults>}
          >
            {data?.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link to={`${base}/${t.id}`} className="flex items-center gap-3">
                    <span className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      <Photo src={t.coverImageUrl} alt="" width={160} variant={t.id} className="h-full w-full" />
                    </span>
                    <span>
                      <span className="block font-semibold text-brand-700 hover:underline">{t.title}</span>
                      {t.isFeatured && <Badge tone="brand">Featured</Badge>}
                    </span>
                  </Link>
                </td>
                <td className={`${van ? 'rt-two' : 'rt-third'} px-4 py-3 text-slate-700`}>{van && t.routeFrom ? `${t.routeFrom} → ${t.destination?.name ?? ''}` : t.destination?.name}</td>
                <td className="rt-third px-4 py-3 text-slate-700">{van ? t.travelTime || '—' : duration(t.durationDays, t.durationNights)}</td>
                <td className="rt-third px-4 py-3 text-right tabular-nums">{peso(t.price)}</td>
                <td className="rt-third px-4 py-3 text-right tabular-nums">
                  <Link to={`/admin/schedules?tourPackageId=${t.id}`} className="text-sea-700 hover:underline">
                    {t.scheduleCount}
                  </Link>
                </td>
                <td className="rt-third px-4 py-3 text-right tabular-nums">
                  <Link to={`/admin/reservations?tourPackageId=${t.id}`} className="text-sea-700 hover:underline">
                    {t.bookingCount}
                  </Link>
                </td>
                <td className="rt-corner px-4 py-3">
                  <Badge tone={STATUS_TONE[t.status]}>{titleCase(t.status)}</Badge>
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
