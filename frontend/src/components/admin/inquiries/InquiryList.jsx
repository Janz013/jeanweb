import { Link, useLocation } from 'react-router-dom'
import useApi from '../../../hooks/useApi'
import useUrlFilters from '../../../hooks/useUrlFilters'
import SearchBox from '../SearchBox'
import FilterSelect from '../FilterSelect'
import Pagination from '../../ui/Pagination'
import { ErrorState, Loading } from '../../ui/States'
import { INQUIRY_STATUS } from '../../../lib/adminStatus'
import { initials, shortWhen } from '../../../lib/inquiryChat'

const KEYS = ['q', 'status', 'assignedToId', 'archived']
const DOT = { NEW: 'bg-amber-500', IN_PROGRESS: 'bg-sea-500', RESOLVED: 'bg-slate-300' }

/**
 * The conversations column of the inquiry inbox: search, status tabs and one row per inquiry, like a
 * messenger's chat list. Filters live in the address so they stay while moving between conversations.
 */
export default function InquiryList({ activeId = null, className = '' }) {
  const [filters, setFilters] = useUrlFilters(KEYS)
  const { search } = useLocation()
  const archived = filters.archived === 'true'
  const { data: staff } = useApi('/admin/staff')
  const { data, meta, loading, error, reload } = useApi('/admin/inquiries', { limit: 20, ...filters })
  const counts = meta?.statusCounts ?? {}
  const tab = (value, label, count) => {
    const on = (filters.status ?? '') === value
    return (
      <button
        key={value || 'all'}
        type="button"
        aria-pressed={on}
        onClick={() => setFilters({ status: value })}
        className={`shrink-0 rounded-full px-3 py-1 max-sm:px-2.5 max-sm:py-2 text-xs font-semibold transition ${on ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
      >
        {label}
        {count !== undefined && <span className="ml-1 tabular-nums opacity-75">{count}</span>}
      </button>
    )
  }

  return (
    <section aria-label="Conversations" className={`flex min-h-0 flex-col bg-white ${className}`}>
      <div className="space-y-2.5 border-b border-slate-100 p-3">
        <SearchBox value={filters.q ?? ''} onChange={(q) => setFilters({ q })} placeholder="Search name, email or message" label="Search inquiries" />
        {!archived && (
          <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {tab('', 'All')}
            {Object.entries(INQUIRY_STATUS).map(([value, s]) => tab(value, s.label, counts[value] ?? 0))}
          </div>
        )}
        <div className="flex items-end justify-between gap-3 *:first:flex-1 sm:flex-wrap sm:items-center sm:justify-start sm:*:first:flex-none">
          <FilterSelect label="Assigned to" value={filters.assignedToId} onChange={(assignedToId) => setFilters({ assignedToId })} options={(staff ?? []).map((u) => ({ value: String(u.id), label: u.fullName }))} allLabel="Anyone" />
          <label className="flex items-center gap-1.5 text-xs text-slate-600 max-sm:py-3">
            <input type="checkbox" className="h-4 w-4 accent-sea-600" checked={archived} onChange={(e) => setFilters({ archived: e.target.checked ? 'true' : '', status: '' })} />
            Archived
          </label>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="m-4" />
        ) : data?.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">{archived ? 'No archived inquiries.' : 'No inquiries match these filters.'}</p>
        ) : (
          <ul>
            {data.map((i) => {
              const active = String(i.id) === String(activeId)
              const unread = i.status === 'NEW'
              return (
                <li key={i.id}>
                  <Link
                    to={`/admin/inquiries/${i.id}${search}`}
                    aria-current={active ? 'page' : undefined}
                    className={`flex gap-3 border-l-[3px] px-3 py-3 transition ${active ? 'border-brand-700 bg-sea-50' : 'border-transparent hover:bg-slate-50'}`}
                  >
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold ${unread ? 'bg-brand-700 text-white' : 'bg-slate-200 text-slate-700'}`} aria-hidden>
                      {initials(i.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={`truncate text-sm ${unread ? 'font-bold text-slate-900' : 'font-medium text-slate-800'}`}>{i.name}</span>
                        <span className={`shrink-0 text-[11px] ${unread ? 'font-semibold text-brand-700' : 'text-slate-500'}`}>{shortWhen(i.respondedAt ?? i.createdAt)}</span>
                      </span>
                      <span className={`block truncate text-[13px] ${unread ? 'font-semibold text-slate-800' : 'text-slate-700'}`}>{i.subject}</span>
                      <span className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{i.response ? `You: ${i.response}` : i.message}</span>
                        <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[i.status] ?? 'bg-slate-300'}`} title={INQUIRY_STATUS[i.status]?.label} aria-hidden />
                        <span className="sr-only">{INQUIRY_STATUS[i.status]?.label}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        {meta?.totalPages > 1 && (
          <div className="border-t border-slate-100 px-2 pb-2">
            <Pagination page={meta.page} totalPages={meta.totalPages} onChange={(page) => setFilters({ page })} />
          </div>
        )}
      </div>
    </section>
  )
}
