import { useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { useToast } from '../../context/toast'
import { AdminHeader, Btn, Panel } from '../../components/admin/ui'
import FilterSelect from '../../components/admin/FilterSelect'
import { ErrorState, Loading } from '../../components/ui/States'
import { BOOKING_STATUS, PAYMENT_METHOD } from '../../lib/bookingStatus'
import { formatDate, peso } from '../../lib/format'
import { todayYmd } from '../../lib/dates'
import DateInput from '../../components/ui/DateInput'

/** Every report the API offers, and which filters each one understands. */
const REPORTS = [
  { id: 'bookings', label: 'Reservations', help: 'Every reservation made in the period, with amounts and statuses.', filters: ['range', 'status', 'tour'] },
  { id: 'monthly-reservations', label: 'Monthly reservations', help: 'Reservations per month for one year.', filters: ['year'] },
  { id: 'annual-reservations', label: 'Reservations per year', help: 'Totals for every year on record.', filters: [] },
  { id: 'popular-packages', label: 'Popular tour packages', help: 'Tours ranked by number of reservations.', filters: ['range'] },
  { id: 'popular-destinations', label: 'Popular destinations', help: 'Destinations ranked by number of reservations.', filters: ['range'] },
  { id: 'customers', label: 'Customers', help: 'Everyone who booked in the period, grouped by email.', filters: ['range'] },
  { id: 'payments', label: 'Payments', help: 'Every payment and refund recorded by staff.', filters: ['range', 'method', 'voided'] },
  { id: 'revenue', label: 'Revenue', help: 'Money received per month by method, minus refunds.', filters: ['range'] },
]
const KEYS = ['type', 'from', 'to', 'year', 'status', 'tourPackageId', 'method', 'includeVoided']
const FORMATS = [
  { id: 'csv', label: 'CSV', icon: FileText },
  { id: 'xlsx', label: 'Excel', icon: FileSpreadsheet },
  { id: 'pdf', label: 'PDF', icon: Download },
]
const dateInput = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sea-400 focus:ring-2 focus:ring-sea-100'

function cell(col, value) {
  if (value === null || value === undefined || value === '') return ''
  if (col.type === 'money') return typeof value === 'number' || /^-?\d+(\.\d+)?$/.test(String(value)) ? peso(value) : value
  if (col.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? formatDate(value) : value
  if (col.type === 'int' && typeof value === 'number') return value.toLocaleString('en-PH')
  return String(value)
}

/** API errors for a blob download arrive as a Blob; read the JSON message out of it. */
async function blobError(err) {
  const data = err?.response?.data
  if (data instanceof Blob) {
    try {
      return JSON.parse(await data.text()).message
    } catch {
      /* not JSON */
    }
  }
  return err?.message
}

export default function ReportsPage() {
  usePageTitle('Reports')
  const [filters, setFilters] = useUrlFilters(KEYS)
  const { notify } = useToast()
  const [downloading, setDownloading] = useState(null)
  const report = REPORTS.find((r) => r.id === filters.type) ?? REPORTS[0]
  const has = (f) => report.filters.includes(f)
  const today = todayYmd()
  const thisYear = Number(today.slice(0, 4))

  const params = {
    ...(has('range') && { from: filters.from, to: filters.to }),
    ...(has('year') && { year: filters.year }),
    ...(has('status') && { status: filters.status }),
    ...(has('tour') && { tourPackageId: filters.tourPackageId }),
    ...(has('method') && { method: filters.method }),
    ...(has('voided') && filters.includeVoided === 'true' && { includeVoided: true }),
  }
  const badRange = has('range') && (filters.from ?? `${thisYear}-01-01`) > (filters.to ?? today)
  const { data, loading, error, reload } = useApi(badRange ? null : `/admin/reports/${report.id}`, params)
  const { data: tours } = useApi(has('tour') ? '/admin/tours' : null, { limit: 100 })

  const download = async (format) => {
    setDownloading(format)
    try {
      const res = await api.get(`/admin/reports/${report.id}`, { params: { ...params, format }, responseType: 'blob', timeout: 60000 })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `${report.id}-${today}.${format}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch (err) {
      notify((await blobError(err)) || 'Could not download the report', 'error')
    } finally {
      setDownloading(null)
    }
  }

  const years = Array.from({ length: 6 }, (_, i) => thisYear - i)
  const empty = data && data.rows.length === 0

  return (
    <>
      <AdminHeader title="Reports" subtitle="Preview a report on screen, then download it as CSV, Excel or PDF. Money figures come from payments recorded by staff." />
      <div className="grid gap-6 lg:grid-cols-4">
        <nav aria-label="Reports" className="min-w-0 lg:col-span-1">
          <ul className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:flex-col lg:overflow-visible">
            {REPORTS.map((r) => {
              const on = r.id === report.id
              return (
                <li key={r.id} className="shrink-0">
                  <button
                    type="button"
                    aria-current={on ? 'page' : undefined}
                    onClick={() => setFilters({ type: r.id === REPORTS[0].id ? '' : r.id, status: '', tourPackageId: '', method: '', includeVoided: '', year: '' })}
                    className={`relative w-full whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition lg:whitespace-normal ${on ? 'bg-sea-50 text-brand-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
                  >
                    {on && <span className="absolute inset-y-2 left-0 hidden w-1 rounded-r-full bg-sea-500 lg:block" aria-hidden />}
                    <span className={`block ${on ? 'font-semibold' : 'font-medium'}`}>{r.label}</span>
                    {on && <span className="mt-0.5 hidden text-xs leading-snug text-sea-800/70 lg:block">{r.help}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="min-w-0 space-y-4 lg:col-span-3">
          <Panel padded={false}>
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
              {has('range') && (
                <>
                  <label className="flex items-center gap-2 text-sm">
                    <span className="text-slate-500">From</span>
                    <DateInput className={dateInput} value={filters.from ?? `${thisYear}-01-01`} max={today} onChange={(e) => setFilters({ from: e.target.value })} />
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <span className="text-slate-500">to</span>
                    <DateInput className={dateInput} value={filters.to ?? today} onChange={(e) => setFilters({ to: e.target.value })} />
                  </label>
                </>
              )}
              {has('year') && <FilterSelect label="Year" value={filters.year ?? String(thisYear)} onChange={(year) => setFilters({ year })} options={years.map((y) => ({ value: String(y), label: String(y) }))} allLabel={String(thisYear)} />}
              {has('status') && <FilterSelect label="Status" value={filters.status} onChange={(status) => setFilters({ status })} options={Object.entries(BOOKING_STATUS).map(([value, v]) => ({ value, label: v.label }))} />}
              {has('tour') && <FilterSelect label="Tour" value={filters.tourPackageId} onChange={(tourPackageId) => setFilters({ tourPackageId })} options={(tours ?? []).map((t) => ({ value: String(t.id), label: t.title }))} />}
              {has('method') && <FilterSelect label="Method" value={filters.method} onChange={(method) => setFilters({ method })} options={Object.entries(PAYMENT_METHOD).map(([value, label]) => ({ value, label }))} />}
              {has('voided') && (
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" className="h-4 w-4 accent-sea-600" checked={filters.includeVoided === 'true'} onChange={(e) => setFilters({ includeVoided: e.target.checked ? 'true' : '' })} />
                  Include voided entries
                </label>
              )}
              {report.filters.length === 0 && <p className="text-sm text-slate-500">This report has no filters.</p>}
              <div className="ml-auto flex flex-wrap gap-2">
                {FORMATS.map((f) => (
                  <Btn key={f.id} variant="outline" size="sm" disabled={Boolean(downloading) || badRange || loading || Boolean(error)} onClick={() => download(f.id)} aria-label={`Download ${report.label} as ${f.label}`}>
                    <f.icon size={14} aria-hidden /> {downloading === f.id ? 'Preparing…' : f.label}
                  </Btn>
                ))}
              </div>
            </div>

            {badRange ? (
              <p className="p-8 text-center text-sm text-accent-700" role="alert">
                The “from” date must be on or before the “to” date.
              </p>
            ) : loading ? (
              <Loading />
            ) : error ? (
              <ErrorState error={error} onRetry={reload} className="my-8" />
            ) : data ? (
              <>
                <div className="border-b border-slate-100 px-4 py-3">
                  <h2 className="font-display text-lg font-bold text-brand-700">{data.title}</h2>
                  {data.subtitle && <p className="text-xs text-slate-500">{data.subtitle}</p>}
                </div>
                {empty ? (
                  <p className="p-8 text-center text-sm text-slate-500">Nothing to show for this period.</p>
                ) : (
                  <div className="max-h-[65vh] overflow-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <caption className="sr-only">{data.title}</caption>
                      <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          {data.columns.map((c) => (
                            <th key={c.key} scope="col" className={`whitespace-nowrap px-3 py-2.5 font-semibold ${c.type === 'money' || c.type === 'int' ? 'text-right' : ''}`}>
                              {c.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.rows.map((r, i) => (
                          <tr key={i} className="hover:bg-slate-50">
                            {data.columns.map((c) => (
                              <td key={c.key} className={`whitespace-nowrap px-3 py-2 ${c.type === 'money' || c.type === 'int' ? 'whitespace-nowrap text-right tabular-nums' : ''}`}>
                                {cell(c, r[c.key])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                      {data.totals && (
                        <tfoot className="sticky bottom-0 border-t-2 border-slate-200 bg-slate-50 font-semibold">
                          <tr>
                            {data.columns.map((c) => (
                              <td key={c.key} className={`whitespace-nowrap px-3 py-2.5 ${c.type === 'money' || c.type === 'int' ? 'whitespace-nowrap text-right tabular-nums' : ''}`}>
                                {cell(c, data.totals[c.key])}
                              </td>
                            ))}
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                )}
              </>
            ) : null}
          </Panel>
          {data && !empty && <p className="text-sm text-slate-500">{data.rows.length} row(s)</p>}
        </div>
      </div>
    </>
  )
}
