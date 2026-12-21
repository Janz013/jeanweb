import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban } from 'lucide-react'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { useAuth } from '../../context/auth'
import { useToast } from '../../context/toast'
import { AdminHeader, Badge, Panel, Table, NoResults } from '../../components/admin/ui'
import FilterSelect from '../../components/admin/FilterSelect'
import SearchBox from '../../components/admin/SearchBox'
import FilterBar from '../../components/admin/FilterBar'
import { VoidDialog } from '../../components/admin/PaymentDialogs'
import StatusBadge from '../../components/booking/StatusBadge'
import Pagination from '../../components/ui/Pagination'
import { ErrorState, Loading } from '../../components/ui/States'
import { PAYMENT_METHOD } from '../../lib/bookingStatus'
import { formatDate, peso } from '../../lib/format'
import DateInput from '../../components/ui/DateInput'

const KEYS = ['tab', 'reference', 'method', 'type', 'from', 'to', 'includeVoided', 'tourPackageId']
const dateInput = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sea-400 focus:ring-2 focus:ring-sea-100'
const TYPES = [
  { value: 'PAYMENT', label: 'Payments' },
  { value: 'REFUND', label: 'Refunds' },
]

function DateRange({ filters, setFilters, label }) {
  return (
    <>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-xs font-medium text-slate-500">{label} from</span>
        <DateInput className={dateInput} value={filters.from ?? ''} onChange={(e) => setFilters({ from: e.target.value })} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-xs font-medium text-slate-500">to</span>
        <DateInput className={dateInput} value={filters.to ?? ''} onChange={(e) => setFilters({ to: e.target.value })} />
      </label>
    </>
  )
}

function Received({ filters, setFilters }) {
  const { user } = useAuth()
  const { notify } = useToast()
  const [voiding, setVoiding] = useState(null)
  const params = { limit: 25, ...filters, tab: undefined, tourPackageId: undefined }
  const { data, meta, loading, error, reload } = useApi('/admin/payments', params)
  const totals = meta?.totals
  const isAdmin = user?.role === 'ADMIN'

  return (
    <>
      <Panel padded={false}>
        <FilterBar
          search={<SearchBox value={filters.reference ?? ''} onChange={(reference) => setFilters({ reference })} placeholder="Reservation reference" label="Search by reference" />}
          activeCount={['method', 'type', 'from', 'to', 'includeVoided'].filter((k) => filters[k]).length}
          moreActive={['from', 'to', 'includeVoided'].filter((k) => filters[k]).length}
          onClear={() => setFilters({ method: '', type: '', from: '', to: '', includeVoided: '' })}
          more={
            <>
              <DateRange filters={filters} setFilters={setFilters} label="Paid" />
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" className="h-4 w-4 accent-sea-600" checked={filters.includeVoided === 'true'} onChange={(e) => setFilters({ includeVoided: e.target.checked ? 'true' : '' })} />
                Show voided
              </label>
            </>
          }
        >
          <FilterSelect label="Method" value={filters.method} onChange={(method) => setFilters({ method })} options={Object.entries(PAYMENT_METHOD).map(([value, label]) => ({ value, label }))} />
          <FilterSelect label="Type" value={filters.type} onChange={(type) => setFilters({ type })} options={TYPES} allLabel="Payments and refunds" />
        </FilterBar>
        {totals && (
          <dl className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 text-center">
            <div className="p-4">
              <dt className="text-xs text-slate-500">Received</dt>
              <dd className="font-display text-lg font-bold tabular-nums text-brand-700">{peso(totals.payments)}</dd>
            </div>
            <div className="p-4">
              <dt className="text-xs text-slate-500">Refunded</dt>
              <dd className="font-display text-lg font-bold tabular-nums text-brand-700">{peso(totals.refunds)}</dd>
            </div>
            <div className="p-4">
              <dt className="text-xs text-slate-500">Net</dt>
              <dd className="font-display text-lg font-bold tabular-nums text-brand-700">{peso(totals.net)}</dd>
            </div>
          </dl>
        )}
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table
            caption="Payments"
            head={['Date', 'Reservation', 'Type', 'Method', { label: 'Amount', className: 'text-right' }, 'Reference no.', 'Recorded by', ...(isAdmin ? [{ label: <span className="sr-only">Actions</span> }] : [])]}
            empty={data?.length === 0 && <NoResults>No payments match these filters.</NoResults>}
          >
            {data?.map((p) => (
              <tr key={p.id} className={p.isVoided ? 'bg-slate-50 text-slate-400' : 'hover:bg-slate-50'}>
                <td className="whitespace-nowrap px-4 py-3">{formatDate(p.paymentDate)}</td>
                <td className="px-4 py-3">
                  <Link to={`/admin/reservations/${p.booking?.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-700 hover:underline">
                    {p.booking?.referenceNo}
                  </Link>
                  <span className="block text-xs text-slate-500">{p.booking?.contactName}</span>
                </td>
                <td className="px-4 py-3">
                  {p.isVoided ? <Badge tone="slate">Voided</Badge> : p.type === 'REFUND' ? <Badge tone="red">Refund</Badge> : <Badge tone="sea">Payment</Badge>}
                </td>
                <td className="px-4 py-3">{PAYMENT_METHOD[p.method] ?? p.method}</td>
                <td className={`px-4 py-3 text-right font-medium tabular-nums ${p.isVoided ? 'line-through' : ''}`}>
                  {p.type === 'REFUND' ? '−' : ''}
                  {peso(p.amount)}
                </td>
                <td className="px-4 py-3 font-mono text-xs">{p.transactionReference || '—'}</td>
                <td className="px-4 py-3 text-xs">
                  {p.recordedBy?.name ?? '—'}
                  {p.isVoided && p.voidReason && <span className="block text-rose-700">Voided: {p.voidReason}</span>}
                </td>
                {isAdmin && (
                  <td className="px-4 py-3 text-right">
                    {!p.isVoided && (
                      <button type="button" onClick={() => setVoiding(p)} className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline" aria-label={`Void ${p.type === 'REFUND' ? 'refund' : 'payment'} for ${p.booking?.referenceNo}`}>
                        <Ban size={12} aria-hidden /> Void
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {meta && <p className="mt-3 text-sm text-slate-500">{meta.total} record(s)</p>}
      <Pagination page={meta?.page ?? 1} totalPages={meta?.totalPages} onChange={(page) => setFilters({ page })} />
      {voiding && (
        <VoidDialog
          payment={voiding}
          referenceNo={voiding.booking?.referenceNo}
          onClose={() => setVoiding(null)}
          onDone={(_, message) => {
            setVoiding(null)
            notify(message || 'Payment voided')
            reload()
          }}
        />
      )}
    </>
  )
}

function Outstanding({ filters, setFilters }) {
  const { data: tours } = useApi('/admin/tours', { limit: 100 })
  const params = { limit: 25, page: filters.page, tourPackageId: filters.tourPackageId, from: filters.from, to: filters.to }
  const { data, meta, loading, error, reload } = useApi('/admin/payments/outstanding', params)
  return (
    <>
      <Panel padded={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <FilterSelect label="Tour" value={filters.tourPackageId} onChange={(tourPackageId) => setFilters({ tourPackageId })} options={(tours ?? []).map((t) => ({ value: String(t.id), label: t.title }))} />
          <DateRange filters={filters} setFilters={setFilters} label="Travel" />
        </div>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table
            caption="Reservations with a balance due"
            head={['Travel date', 'Reservation', 'Tour', 'Status', { label: 'Total', className: 'text-right' }, { label: 'Paid', className: 'text-right' }, { label: 'Balance', className: 'text-right' }]}
            empty={data?.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No balances due. Every active reservation is fully paid.</p>}
          >
            {data?.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-3">{formatDate(b.travelDate)}</td>
                <td className="px-4 py-3">
                  <Link to={`/admin/reservations/${b.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-700 hover:underline">
                    {b.referenceNo}
                  </Link>
                  <span className="block text-xs text-slate-500">
                    {b.contactName} · {b.contactPhone}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-700">{b.tourPackage?.title}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={b.status} />
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{peso(b.totalAmount)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{peso(b.amountPaid)}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums text-rose-700">{peso(b.balance)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {meta && <p className="mt-3 text-sm text-slate-500">{meta.total} reservation(s) with a balance</p>}
      <Pagination page={meta?.page ?? 1} totalPages={meta?.totalPages} onChange={(page) => setFilters({ page })} />
    </>
  )
}

export default function PaymentsPage() {
  usePageTitle('Payments')
  const [filters, setFilters] = useUrlFilters(KEYS)
  const tab = filters.tab === 'due' ? 'due' : 'received'
  const tabs = [
    { id: 'received', label: 'Payments received' },
    { id: 'due', label: 'Balances due' },
  ]
  // Switching tabs clears the other tab's filters.
  const switchTo = (id) => setFilters(Object.fromEntries([...KEYS.map((k) => [k, '']), ['tab', id === 'due' ? 'due' : '']]))
  return (
    <>
      <AdminHeader title="Payments" subtitle="Money received outside the website (cash, GCash, Maya, bank). To record a payment, open the reservation."
        toolbar={
          <div role="tablist" aria-label="Payments view" className="admin-card flex gap-1 p-1.5 sm:inline-flex">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => tab !== t.id && switchTo(t.id)}
                className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === t.id ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-50 hover:text-brand-700'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />
      {tab === 'due' ? <Outstanding filters={filters} setFilters={setFilters} /> : <Received filters={filters} setFilters={setFilters} />}
    </>
  )
}
