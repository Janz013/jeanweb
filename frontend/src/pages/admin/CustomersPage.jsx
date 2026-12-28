import { Link } from 'react-router-dom'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { AdminHeader, Initials, Panel, Table } from '../../components/admin/ui'
import SearchBox from '../../components/admin/SearchBox'
import Pagination from '../../components/ui/Pagination'
import { ErrorState, Loading } from '../../components/ui/States'
import { formatDate, peso } from '../../lib/format'

export default function CustomersPage() {
  usePageTitle('Customers')
  const [filters, setFilters] = useUrlFilters(['q'])
  const { data, meta, loading, error, reload } = useApi('/admin/customers', { limit: 20, ...filters })
  return (
    <>
      <AdminHeader title="Customers" subtitle="Travelers have no accounts. Everyone who reserved is listed here, grouped by email address." />
      <Panel padded={false}>
        <div className="border-b border-slate-100 p-4">
          <SearchBox value={filters.q ?? ''} onChange={(q) => setFilters({ q })} placeholder="Name, email or phone" label="Search customers" />
        </div>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table caption="Customers" head={['Name', 'Email', 'Phone', { label: 'Reservations', className: 'text-right' }, { label: 'Total paid', className: 'text-right' }, 'Last reservation']} empty={data?.length === 0 && <p className="p-8 text-center text-sm text-slate-500">{filters.q ? 'No customers match this search.' : 'No reservations yet.'}</p>}>
            {data?.map((c) => (
              <tr key={c.email}>
                <td className="px-4 py-3">
                  <Link to={`/admin/customers/detail?email=${encodeURIComponent(c.email)}`} className="group inline-flex items-center gap-3 font-semibold text-brand-700">
                    <Initials name={c.name} />
                    <span className="group-hover:underline">{c.name}</span>
                  </Link>
                </td>
                <td className="rt-wide rt-bare px-4 py-3 text-slate-700">{c.email}</td>
                <td className="rt-wide rt-bare px-4 py-3 text-slate-700">{c.phone}</td>
                <td className="rt-third px-4 py-3 text-right tabular-nums">{c.bookingCount}</td>
                <td className="rt-third px-4 py-3 text-right tabular-nums">{peso(c.totalPaid)}</td>
                <td className="rt-third px-4 py-3 text-slate-600">{formatDate(c.lastBookingAt?.slice(0, 10))}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Pagination page={meta?.page ?? 1} totalPages={meta?.totalPages} onChange={(page) => setFilters({ page })} />
    </>
  )
}
