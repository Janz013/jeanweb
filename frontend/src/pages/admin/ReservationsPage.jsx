import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { BadgeCheck, Check, Handshake, MessageSquareWarning, Printer, UserPlus, X } from 'lucide-react'
import api from '../../lib/api'
import { useToast } from '../../context/toast'
import { todayYmd } from '../../lib/dates'
import { applyServerErrors } from '../../lib/formErrors'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { AdminHeader, Btn, Modal, Panel, Table, TourThumb, NoResults } from '../../components/admin/ui'
import SearchBox from '../../components/admin/SearchBox'
import FilterSelect from '../../components/admin/FilterSelect'
import FilterBar from '../../components/admin/FilterBar'
import StatusBadge from '../../components/booking/StatusBadge'
import Pagination from '../../components/ui/Pagination'
import { ErrorState, Loading } from '../../components/ui/States'
import { BOOKING_STATUS, PAYMENT_STATUS } from '../../lib/bookingStatus'
import { formatDate, peso } from '../../lib/format'
import DateInput from '../../components/ui/DateInput'
import PartnerGuestDialog from '../../components/admin/PartnerGuestDialog'

const KEYS = ['q', 'status', 'paymentStatus', 'tourPackageId', 'scheduleId', 'travelFrom', 'travelTo', 'sort', 'flag']
const FLAGS = [
  { value: 'payment_claim', label: 'Says they paid' },
  { value: 'cancel_request', label: 'Asks to cancel' },
]

/** Confirm or reject a pending reservation without opening it. */
function QuickActions({ booking, onDone }) {
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { remarks: '' } })
  if (booking.status !== 'PENDING') return null
  const canConfirm = booking.travelDate >= todayYmd()
  const send = async (status, remarks) => {
    const res = await api.patch(`/admin/bookings/${booking.id}/status`, { status, ...(remarks && { remarks }) })
    notify(res.data.message || 'Reservation updated')
    onDone()
  }
  const confirm = async () => {
    setBusy(true)
    try {
      await send('CONFIRMED')
    } catch (err) {
      notify(err.message || 'Could not confirm', 'error')
    } finally {
      setBusy(false)
    }
  }
  const reject = async ({ remarks }) => {
    try {
      await send('REJECTED', remarks.trim())
      setRejecting(false)
    } catch (err) {
      applyServerErrors(err, setError, ['remarks'])
    }
  }
  return (
    <div className="flex justify-end gap-1.5">
      {canConfirm && (
        <Btn size="sm" onClick={confirm} disabled={busy} aria-label={`Confirm ${booking.referenceNo}`}>
          <Check size={14} aria-hidden /> Confirm
        </Btn>
      )}
      <Btn variant="danger" size="sm" onClick={() => setRejecting(true)} aria-label={`Reject ${booking.referenceNo}`}>
        <X size={14} aria-hidden />
      </Btn>
      {rejecting && (
        <Modal
          title={`Reject ${booking.referenceNo}`}
          onClose={() => setRejecting(false)}
          footer={
            <>
              <Btn variant="ghost" onClick={() => setRejecting(false)}>
                Back
              </Btn>
              <Btn variant="dangerSolid" type="submit" form={`reject-${booking.id}`} disabled={formState.isSubmitting}>
                {formState.isSubmitting ? 'Saving…' : 'Reject'}
              </Btn>
            </>
          }
        >
          <form id={`reject-${booking.id}`} onSubmit={handleSubmit(reject)} noValidate className="space-y-4 text-left">
            <p className="text-sm text-slate-600">The traveler is emailed the reason.</p>
            <FormAlert>{formState.errors.root?.message}</FormAlert>
            <Field label="Reason (sent to the traveler)" htmlFor={`reason-${booking.id}`} error={formState.errors.remarks?.message}>
              <textarea id={`reason-${booking.id}`} rows={3} className={inputCls(formState.errors.remarks)} {...register('remarks', { validate: (v) => v.trim().length > 0 || 'Please give a reason', maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
            </Field>
          </form>
        </Modal>
      )}
    </div>
  )
}
/** One reservation row. Inside a cart reservation (`line`), it is indented and links to that tour. */
function BookingRow({ b, onDone, line = false }) {
  return (
    <tr className={line ? 'bg-sea-50/20 text-[13px]' : ''}>
      <td className={line ? 'py-2 pl-8 pr-4' : 'px-4 py-3'}>
        <Link to={`/admin/reservations/${b.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-700 hover:underline">
          {line && b.trip && b.referenceNo.startsWith(`${b.trip.referenceNo}-`) ? `└ ${b.referenceNo.slice(b.trip.referenceNo.length)}` : b.referenceNo}
        </Link>
        {!line && <span className="block text-xs text-slate-500">{formatDate(b.createdAt?.slice(0, 10))}</span>}
        <span className="mt-1 flex flex-wrap gap-1">
          {b.partnerAgency && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200" title={`Guest of ${b.partnerAgency}`}>
              <Handshake size={12} aria-hidden /> {b.partnerAgency}
            </span>
          )}
          {b.paymentClaim && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sea-50 px-2 py-0.5 text-[11px] font-semibold text-sea-800 ring-1 ring-sea-200">
              <BadgeCheck size={12} aria-hidden /> Says paid
            </span>
          )}
          {b.cancelRequest && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
              <MessageSquareWarning size={12} aria-hidden /> Asks to cancel
            </span>
          )}
        </span>
      </td>
      <td className="px-4 py-3">
        {/* One group, so on phones the phone number sits under the name. */}
        {!line && (
          <span className="block">
            <span className="block font-medium text-slate-800">{b.contactName}</span>
            <span className="block text-xs text-slate-500">{b.contactPhone}</span>
          </span>
        )}
      </td>
      <td className="px-4 py-3 text-slate-700">
        <span className="flex items-center gap-2">
          <TourThumb tour={b.tourPackage} className={line ? 'hidden h-7 w-7 sm:block' : 'hidden h-8 w-8 sm:block'} />
          <span className="min-w-0">{b.tourPackage?.title}</span>
        </span>
      </td>
      <td className="whitespace-nowrap px-4 py-3">{formatDate(b.travelDate)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{b.numTravelers}</td>
      <td className="px-4 py-3 text-right">
        {b.partnerAgency ? <span className="whitespace-nowrap text-xs text-slate-500">Not tracked</span> : <Amount total={b.totalAmount} balance={b.balance} />}
      </td>
      <td className="px-4 py-3">
        <span className="flex flex-col items-end gap-1 sm:items-start">
          <StatusBadge status={b.status} />
          {!b.partnerAgency && <StatusBadge status={b.paymentStatus} kind="payment" />}
        </span>
      </td>
      <td className="px-4 py-3">
        {!line && <QuickActions booking={b} onDone={onDone} />}
      </td>
    </tr>
  )
}

/** Tours reserved together that sit next to each other on this page, kept as one group. */
function groupByTrip(rows) {
  const groups = []
  for (const b of rows) {
    const last = groups.at(-1)
    if (b.trip && last?.trip?.id === b.trip.id) last.rows.push(b)
    else groups.push({ trip: b.trip ?? null, rows: [b] })
  }
  return groups
}

const sum = (rows, key) => rows.reduce((n, b) => n + Number(b[key] ?? 0), 0)

/** Total, with what is still owed under it (or "Paid in full"). */
function Amount({ total, balance, strong = false }) {
  const owed = Number(balance) > 0
  return (
    <span className="inline-block whitespace-nowrap text-right tabular-nums">
      <span className={`block ${strong ? 'font-semibold' : ''} text-slate-800`}>{peso(total)}</span>
      <span className={`block text-xs ${owed ? 'font-semibold text-rose-700' : 'text-slate-500'}`}>{owed ? `${peso(balance)} due` : 'Paid in full'}</span>
    </span>
  )
}

/** A cart reservation: one row for the whole reservation, then its tours. */
function TripRows({ trip, rows, onDone }) {
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const first = rows[0]
  const active = rows.filter((b) => !['REJECTED', 'CANCELLED'].includes(b.status))
  const statuses = [...new Set(rows.map((b) => b.status))]
  const pays = [...new Set(rows.map((b) => b.paymentStatus))]
  const dates = rows.map((b) => b.travelDate).sort()
  const canConfirm = rows.some((b) => b.status === 'PENDING' && b.travelDate >= todayYmd())
  const confirmAll = async () => {
    setBusy(true)
    try {
      const res = await api.patch(`/admin/trips/${trip.id}/status`, { status: 'CONFIRMED' })
      notify(res.data.message || 'Reservation confirmed')
      onDone()
    } catch (err) {
      notify(err.message || 'Could not confirm', 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <tr className="bg-sea-50/60 hover:bg-sea-50">
        <td className="px-4 py-3">
          <Link to={`/admin/trips/${trip.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-700 hover:underline">
            {trip.referenceNo}
          </Link>
          <span className="block text-xs text-slate-500">{formatDate(first.createdAt?.slice(0, 10))}</span>
        </td>
        <td className="px-4 py-3">
          <span className="block">
            <span className="block font-medium text-slate-800">{first.contactName}</span>
            <span className="block text-xs text-slate-500">{first.contactPhone}</span>
          </span>
        </td>
        <td className="px-4 py-3 font-semibold text-brand-700">
          {trip.tours ?? rows.length} tours
          {(trip.tours ?? rows.length) > rows.length && <span className="block text-xs font-normal text-slate-500">{rows.length} shown here</span>}
        </td>
        <td className="whitespace-nowrap px-4 py-3">
          <span className="block">
            {formatDate(dates[0])}
            {dates.at(-1) !== dates[0] && <span className="block text-xs text-slate-500">to {formatDate(dates.at(-1))}</span>}
          </span>
        </td>
        <td className="px-4 py-3 text-right tabular-nums">{sum(active, 'numTravelers')}</td>
        <td className="px-4 py-3 text-right">
          <Amount total={sum(active, 'totalAmount')} balance={sum(active, 'balance')} strong />
        </td>
        <td className="px-4 py-3">
          <span className="flex flex-col items-end gap-1 sm:items-start">
            {statuses.length === 1 ? <StatusBadge status={statuses[0]} /> : <span className="text-xs text-slate-500">Mixed statuses</span>}
            {pays.length === 1 ? <StatusBadge status={pays[0]} kind="payment" /> : <span className="text-xs text-slate-500">Mixed payments</span>}
          </span>
        </td>
        <td className="px-4 py-3">
          <div className="flex justify-end gap-1.5">
            {canConfirm && (
              <Btn size="sm" className="whitespace-nowrap" onClick={confirmAll} disabled={busy} aria-label={`Confirm all of ${trip.referenceNo}`}>
                <Check size={14} aria-hidden /> Confirm all
              </Btn>
            )}
          </div>
        </td>
      </tr>
      {rows.map((b) => (
        <BookingRow key={b.id} b={b} onDone={onDone} line />
      ))}
    </>
  )
}

const toOptions = (map) => Object.entries(map).map(([value, v]) => ({ value, label: v.label }))
const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'travel_asc', label: 'Travel date (soonest)' },
  { value: 'travel_desc', label: 'Travel date (latest)' },
]

export default function ReservationsPage() {
  usePageTitle('Reservations')
  const [filters, setFilters] = useUrlFilters(KEYS)
  const { data: tours } = useApi('/admin/tours', { limit: 100 })
  const { data, meta, loading, error, reload } = useApi('/admin/bookings', { limit: 20, sort: 'newest', ...filters })
  const dateInput = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sea-400 focus:ring-2 focus:ring-sea-100'
  const moreActive = ['paymentStatus', 'tourPackageId', 'travelFrom', 'travelTo'].filter((k) => filters[k]).length + (filters.sort && filters.sort !== 'newest' ? 1 : 0)
  const activeCount = moreActive + ['status', 'flag'].filter((k) => filters[k]).length
  const clearAll = () => setFilters(Object.fromEntries(KEYS.filter((k) => k !== 'q' && k !== 'scheduleId').map((k) => [k, ''])))
  const [adding, setAdding] = useState(false)

  return (
    <>
      <AdminHeader
        title="Reservations"
        subtitle="Every reservation made on the website, and guests from partner agencies. Open one to confirm, reject, complete or cancel it."
        actions={
          <Btn variant="outline" onClick={() => setAdding(true)}>
            <UserPlus size={16} aria-hidden /> Add partner guest
          </Btn>
        }
      />
      {adding && <PartnerGuestDialog onClose={() => setAdding(false)} />}
      <Panel padded={false}>
        <FilterBar
          search={<SearchBox value={filters.q ?? ''} onChange={(q) => setFilters({ q })} placeholder="Reference, name, email or phone" label="Search reservations" />}
          activeCount={activeCount}
          moreActive={moreActive}
          onClear={clearAll}
          more={
            <>
              <FilterSelect label="Payment" value={filters.paymentStatus} onChange={(paymentStatus) => setFilters({ paymentStatus })} options={toOptions(PAYMENT_STATUS)} />
              <FilterSelect label="Tour" value={filters.tourPackageId} onChange={(tourPackageId) => setFilters({ tourPackageId })} options={(tours ?? []).map((t) => ({ value: String(t.id), label: t.title }))} />
              <label className="flex items-center gap-2 text-sm">
                <span className="text-xs font-medium text-slate-500">Travel from</span>
                <DateInput className={dateInput} value={filters.travelFrom ?? ''} onChange={(e) => setFilters({ travelFrom: e.target.value })} />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <span className="text-xs font-medium text-slate-500">to</span>
                <DateInput className={dateInput} value={filters.travelTo ?? ''} onChange={(e) => setFilters({ travelTo: e.target.value })} />
              </label>
              <FilterSelect label="Sort" value={filters.sort ?? 'newest'} onChange={(sort) => setFilters({ sort })} options={SORTS} allLabel="Newest first" />
            </>
          }
          extra={
            filters.scheduleId && (
              <>
                <button type="button" onClick={() => setFilters({ scheduleId: '' })} className="inline-flex items-center gap-1 rounded-full bg-sea-50 px-3 py-1 text-xs font-semibold text-sea-800 ring-1 ring-sea-200">
                  One departure only <X size={14} aria-label="Show all departures" />
                </button>
                <a href={`${api.defaults.baseURL ?? '/api'}/admin/schedules/${encodeURIComponent(filters.scheduleId)}/manifest`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-800">
                  <Printer size={14} aria-hidden /> Print manifest
                </a>
              </>
            )
          }
        >
          <FilterSelect label="Status" value={filters.status} onChange={(status) => setFilters({ status })} options={toOptions(BOOKING_STATUS)} />
          <FilterSelect label="Needs" value={filters.flag} onChange={(flag) => setFilters({ flag })} options={FLAGS} allLabel="Anything" />
        </FilterBar>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table
            caption="Reservations"
            head={['Reference', 'Booked by', 'Tour', 'Travel date', { label: 'Pax', className: 'text-right' }, { label: 'Amount', className: 'text-right' }, 'Status', { label: 'Actions', className: 'text-right' }]}
            empty={data?.length === 0 && <NoResults>No reservations match these filters.</NoResults>}
          >
            {groupByTrip(data ?? []).map((g) =>
              g.trip ? <TripRows key={`trip-${g.trip.id}`} trip={g.trip} rows={g.rows} onDone={reload} /> : <BookingRow key={g.rows[0].id} b={g.rows[0]} onDone={reload} />,
            )}
          </Table>
        )}
      </Panel>
      {meta && <p className="mt-3 text-sm text-slate-500">{meta.total} reservation(s)</p>}
      <Pagination page={meta?.page ?? 1} totalPages={meta?.totalPages} onChange={(page) => setFilters({ page })} />
    </>
  )
}
