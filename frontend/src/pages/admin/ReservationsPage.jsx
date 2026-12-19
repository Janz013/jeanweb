import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { ArrowRightLeft, BadgeCheck, Check, MessageSquareWarning, Printer, X } from 'lucide-react'
import api from '../../lib/api'
import { useToast } from '../../context/toast'
import { todayYmd } from '../../lib/dates'
import { applyServerErrors } from '../../lib/formErrors'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { AdminHeader, Btn, Modal, Panel, Table } from '../../components/admin/ui'
import SearchBox from '../../components/admin/SearchBox'
import FilterSelect from '../../components/admin/FilterSelect'
import StatusBadge from '../../components/booking/StatusBadge'
import Pagination from '../../components/ui/Pagination'
import { ErrorState, Loading } from '../../components/ui/States'
import { BOOKING_STATUS, PAYMENT_STATUS } from '../../lib/bookingStatus'
import { formatDate, peso } from '../../lib/format'
import DateInput from '../../components/ui/DateInput'

const KEYS = ['q', 'status', 'paymentStatus', 'tourPackageId', 'scheduleId', 'travelFrom', 'travelTo', 'sort', 'flag']
const FLAGS = [
  { value: 'payment_claim', label: 'Says they paid' },
  { value: 'cancel_request', label: 'Asks to cancel' },
  { value: 'transferred', label: 'With a partner agency' },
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
        <Btn variant="sea" size="sm" onClick={confirm} disabled={busy} aria-label={`Confirm ${booking.referenceNo}`}>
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
              <Btn variant="accent" type="submit" form={`reject-${booking.id}`} disabled={formState.isSubmitting}>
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

  return (
    <>
      <AdminHeader title="Reservations" subtitle="Every reservation made on the website. Open one to confirm, reject, complete or cancel it." />
      <Panel padded={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <SearchBox value={filters.q ?? ''} onChange={(q) => setFilters({ q })} placeholder="Reference, name, email or phone" label="Search reservations" />
          <FilterSelect label="Status" value={filters.status} onChange={(status) => setFilters({ status })} options={toOptions(BOOKING_STATUS)} />
          <FilterSelect label="Payment" value={filters.paymentStatus} onChange={(paymentStatus) => setFilters({ paymentStatus })} options={toOptions(PAYMENT_STATUS)} />
          <FilterSelect label="Tour" value={filters.tourPackageId} onChange={(tourPackageId) => setFilters({ tourPackageId })} options={(tours ?? []).map((t) => ({ value: String(t.id), label: t.title }))} />
          <label className="flex items-center gap-2 text-sm">
            <span className="text-slate-500">Travel from</span>
            <DateInput className={dateInput} value={filters.travelFrom ?? ''} onChange={(e) => setFilters({ travelFrom: e.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-slate-500">to</span>
            <DateInput className={dateInput} value={filters.travelTo ?? ''} onChange={(e) => setFilters({ travelTo: e.target.value })} />
          </label>
          <FilterSelect label="Sort" value={filters.sort ?? 'newest'} onChange={(sort) => setFilters({ sort })} options={SORTS} allLabel="Newest first" />
          <FilterSelect label="Needs" value={filters.flag} onChange={(flag) => setFilters({ flag })} options={FLAGS} allLabel="Anything" />
          {filters.scheduleId && (
            <button type="button" onClick={() => setFilters({ scheduleId: '' })} className="inline-flex items-center gap-1 rounded-full bg-sea-50 px-3 py-1 text-xs font-semibold text-sea-800 ring-1 ring-sea-200">
              One departure only <X size={14} aria-label="Show all departures" />
            </button>
          )}
          {filters.scheduleId && (
            <a href={`${api.defaults.baseURL ?? '/api'}/admin/schedules/${encodeURIComponent(filters.scheduleId)}/manifest`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-800">
              <Printer size={14} aria-hidden /> Print manifest
            </a>
          )}
        </div>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table
            caption="Reservations"
            head={['Reference', 'Booked by', 'Tour', 'Travel date', { label: 'Pax', className: 'text-right' }, { label: 'Total', className: 'text-right' }, { label: 'Balance', className: 'text-right' }, 'Status', 'Payment', { label: 'Actions', className: 'text-right' }]}
            empty={data?.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No reservations match these filters.</p>}
          >
            {data?.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link to={`/admin/reservations/${b.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-700 hover:underline">
                    {b.referenceNo}
                  </Link>
                  <span className="block text-xs text-slate-500">{formatDate(b.createdAt?.slice(0, 10))}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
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
                    {b.transfer && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-800 ring-1 ring-brand-200">
                        <ArrowRightLeft size={12} aria-hidden /> Partner
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className="block font-medium text-slate-800">{b.contactName}</span>
                  <span className="block text-xs text-slate-500">{b.contactPhone}</span>
                </td>
                <td className="px-4 py-3 text-slate-700">{b.tourPackage?.title}</td>
                <td className="whitespace-nowrap px-4 py-3">{formatDate(b.travelDate)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{b.numTravelers}</td>
                <td className="px-4 py-3 text-right tabular-nums">{peso(b.totalAmount)}</td>
                <td className={`px-4 py-3 text-right tabular-nums ${Number(b.balance) > 0 ? 'font-semibold text-accent-700' : 'text-slate-500'}`}>{peso(b.balance)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={b.status} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={b.paymentStatus} kind="payment" />
                </td>
                <td className="px-4 py-3">
                  <QuickActions booking={b} onDone={reload} />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {meta && <p className="mt-3 text-sm text-slate-500">{meta.total} reservation(s)</p>}
      <Pagination page={meta?.page ?? 1} totalPages={meta?.totalPages} onChange={(page) => setFilters({ page })} />
    </>
  )
}
