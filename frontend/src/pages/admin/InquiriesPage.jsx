import { Link } from 'react-router-dom'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { AdminHeader, Badge, Panel, Table, NoResults } from '../../components/admin/ui'
import SearchBox from '../../components/admin/SearchBox'
import FilterSelect from '../../components/admin/FilterSelect'
import FilterBar from '../../components/admin/FilterBar'
import Pagination from '../../components/ui/Pagination'
import { ErrorState, Loading } from '../../components/ui/States'
import { INQUIRY_STATUS } from '../../lib/adminStatus'

const KEYS = ['q', 'status', 'assignedToId', 'archived']
const when = (iso) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })

export default function InquiriesPage() {
  usePageTitle('Inquiries')
  const [filters, setFilters] = useUrlFilters(KEYS)
  const archived = filters.archived === 'true'
  const { data: staff } = useApi('/admin/staff')
  const { data, meta, loading, error, reload } = useApi('/admin/inquiries', { limit: 20, ...filters })
  const counts = meta?.statusCounts ?? {}

  return (
    <>
      <AdminHeader title="Inquiries" subtitle="Messages sent from the website's contact form. Open one to reply by email, assign it, or mark it resolved." />
      {!archived && (
        <div className="mb-4 flex flex-wrap gap-2">
          {Object.entries(INQUIRY_STATUS).map(([value, s]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filters.status === value}
              onClick={() => setFilters({ status: filters.status === value ? '' : value })}
              className={`rounded-full px-3 py-1 text-sm font-semibold ring-1 transition ${filters.status === value ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-slate-200 hover:ring-sea-300'}`}
            >
              {s.label} <span className="tabular-nums opacity-75">{counts[value] ?? 0}</span>
            </button>
          ))}
        </div>
      )}
      <Panel padded={false}>
        <FilterBar
          search={<SearchBox value={filters.q ?? ''} onChange={(q) => setFilters({ q })} placeholder="Name, email, subject or message" label="Search inquiries" />}
          activeCount={['status', 'assignedToId', 'archived'].filter((k) => filters[k]).length}
          onClear={() => setFilters({ status: '', assignedToId: '', archived: '' })}
        >
          <FilterSelect label="Status" value={filters.status} onChange={(status) => setFilters({ status })} options={Object.entries(INQUIRY_STATUS).map(([value, s]) => ({ value, label: s.label }))} />
          <FilterSelect label="Assigned to" value={filters.assignedToId} onChange={(assignedToId) => setFilters({ assignedToId })} options={(staff ?? []).map((u) => ({ value: String(u.id), label: u.fullName }))} allLabel="Anyone" />
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="h-4 w-4 accent-sea-600" checked={archived} onChange={(e) => setFilters({ archived: e.target.checked ? 'true' : '' })} />
            Show archived only
          </label>
        </FilterBar>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table
            caption="Inquiries"
            head={['From', 'Subject', 'Received', 'Assigned to', 'Status']}
            empty={data?.length === 0 && <NoResults>{archived ? 'No archived inquiries.' : 'No inquiries match these filters.'}</NoResults>}
          >
            {data?.map((i) => (
              <tr key={i.id} className={`hover:bg-slate-50 ${i.status === 'NEW' ? 'font-semibold' : ''}`}>
                <td className="px-4 py-3">
                  <span className="block text-slate-800">{i.name}</span>
                  <span className="block text-xs font-normal text-slate-500">{i.email}</span>
                </td>
                <td className="max-w-xs px-4 py-3">
                  <Link to={`/admin/inquiries/${i.id}`} className="text-brand-700 hover:underline">
                    {i.subject}
                  </Link>
                  <span className="block truncate text-xs font-normal text-slate-500">{i.message}</span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs font-normal text-slate-600">{when(i.createdAt)}</td>
                <td className="px-4 py-3 font-normal">{i.assignedTo?.name ?? <span className="text-slate-400">Unassigned</span>}</td>
                <td className="px-4 py-3">
                  <Badge tone={INQUIRY_STATUS[i.status]?.tone}>{INQUIRY_STATUS[i.status]?.label ?? i.status}</Badge>
                  {i.isArchived && (
                    <span className="ml-1">
                      <Badge>Archived</Badge>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {meta && <p className="mt-3 text-sm text-slate-500">{meta.total} inquiry(ies)</p>}
      <Pagination page={meta?.page ?? 1} totalPages={meta?.totalPages} onChange={(page) => setFilters({ page })} />
    </>
  )
}
