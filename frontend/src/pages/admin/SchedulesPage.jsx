import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { CalendarDays, CalendarPlus, CalendarRange, List, MoreHorizontal } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { useToast } from '../../context/toast'
import { AdminHeader, Badge, Btn, Modal, Panel, Table } from '../../components/admin/ui'
import FilterSelect from '../../components/admin/FilterSelect'
import Pagination from '../../components/ui/Pagination'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import { STATUS_TONE, titleCase } from '../../lib/adminStatus'
import { formatDate, formatTime, peso } from '../../lib/format'
import { addDaysYmd, todayYmd } from '../../lib/dates'
import { applyServerErrors } from '../../lib/formErrors'
import Select from '../../components/ui/Select'
import DateInput from '../../components/ui/DateInput'
import AvailabilityCalendar from '../../components/admin/AvailabilityCalendar'

const STATUSES = ['OPEN', 'CLOSED', 'CANCELLED', 'COMPLETED'].map((v) => ({ value: v, label: titleCase(v) }))
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const TIME_RULE = { pattern: { value: /^([01]\d|2[0-3]):[0-5]\d$/, message: 'Use a time like 07:00' } }
const PRICE_RULE = { pattern: { value: /^\d{1,10}(\.\d{1,2})?$/, message: 'Enter an amount like 2500 or 2500.50' } }

function ScheduleForm({ tours, schedule, onClose, onSaved }) {
  const editing = Boolean(schedule)
  const tomorrow = addDaysYmd(todayYmd(), 1)
  const dateLocked = editing && schedule.reservedSlots > 0
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: editing
      ? { departureDate: schedule.departureDate, departureTime: schedule.departureTime ?? '', maxCapacity: schedule.maxCapacity, priceOverride: schedule.priceOverride ?? '', status: schedule.status, notes: schedule.notes ?? '' }
      : { tourPackageId: tours[0]?.id ?? '', departureDate: tomorrow, departureTime: '07:00', maxCapacity: 20, priceOverride: '', notes: '' },
  })
  const e = formState.errors
  const onSubmit = async (v) => {
    const body = {
      ...(!editing && { tourPackageId: Number(v.tourPackageId) }),
      ...(!dateLocked && (!editing || v.departureDate !== schedule.departureDate) && { departureDate: v.departureDate }),
      departureTime: v.departureTime || (editing ? '' : undefined),
      maxCapacity: Number(v.maxCapacity),
      priceOverride: v.priceOverride === '' ? null : v.priceOverride,
      notes: v.notes.trim() || null,
      ...(editing && { status: v.status }),
    }
    try {
      const res = editing ? await api.patch(`/admin/schedules/${schedule.id}`, body) : await api.post('/admin/schedules', body)
      onSaved(editing ? 'Schedule saved' : 'Departure added', res.data.data)
    } catch (err) {
      applyServerErrors(err, setError, ['tourPackageId', 'departureDate', 'departureTime', 'maxCapacity', 'priceOverride', 'status', 'notes'])
    }
  }
  return (
    <Modal
      title={editing ? `Edit departure: ${formatDate(schedule.departureDate)}` : 'Add a departure'}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="schedule-form" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : 'Save'}
          </Btn>
        </>
      }
    >
      <form id="schedule-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FormAlert>{e.root?.message}</FormAlert>
        </div>
        {!editing && (
          <div className="sm:col-span-2">
            <Field label="Tour" htmlFor="s-tour" error={e.tourPackageId?.message}>
              <Select id="s-tour" className={inputCls(e.tourPackageId)} {...register('tourPackageId', { required: 'Choose a tour' })}>
                {tours.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
        <Field label="Departure date" htmlFor="s-date" error={e.departureDate?.message} hint={dateLocked ? 'Locked: this departure has reservations.' : undefined}>
          <DateInput id="s-date" min={tomorrow} disabled={dateLocked} className={inputCls(e.departureDate)} {...register('departureDate', { required: 'Choose a date' })} />
        </Field>
        <Field label="Pick-up time" htmlFor="s-time" optional error={e.departureTime?.message}>
          <input id="s-time" type="time" className={inputCls(e.departureTime)} {...register('departureTime', TIME_RULE)} />
        </Field>
        <Field label="Seats we can take" htmlFor="s-cap" error={e.maxCapacity?.message} hint={`Only for your planning: customers are never refused. Travelers above this are flagged so you can pass them to a partner agency.${editing ? ` ${schedule.reservedSlots} reserved so far.` : ''}`}>
          <input id="s-cap" type="number" min={1} max={1000} className={inputCls(e.maxCapacity)} {...register('maxCapacity', { required: 'Enter the number of seats', min: { value: 1, message: 'At least 1' }, max: { value: 1000, message: 'At most 1000' } })} />
        </Field>
        <Field label="Price per person" htmlFor="s-price" optional error={e.priceOverride?.message} hint="Leave empty to use the tour's price.">
          <input id="s-price" inputMode="decimal" className={inputCls(e.priceOverride)} {...register('priceOverride', PRICE_RULE)} />
        </Field>
        {editing && (
          <Field label="Status" htmlFor="s-status" hint="Closed departures stay on the calendar but take no new reservations.">
            <Select id="s-status" className={inputCls(false)} {...register('status')}>
              <option value="OPEN">Open for reservations</option>
              <option value="CLOSED">Closed</option>
            </Select>
          </Field>
        )}
        <div className="sm:col-span-2">
          <Field label="Notes" htmlFor="s-notes" optional error={e.notes?.message}>
            <input id="s-notes" className={inputCls(e.notes)} {...register('notes', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

function BulkForm({ tours, onClose, onSaved }) {
  const tomorrow = addDaysYmd(todayYmd(), 1)
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { tourPackageId: tours[0]?.id ?? '', startDate: tomorrow, endDate: addDaysYmd(tomorrow, 29), weekdays: [], departureTime: '07:00', maxCapacity: 20, priceOverride: '' },
  })
  const e = formState.errors
  const onSubmit = async (v) => {
    try {
      const res = await api.post('/admin/schedules/bulk', {
        tourPackageId: Number(v.tourPackageId),
        startDate: v.startDate,
        endDate: v.endDate,
        weekdays: (v.weekdays || []).map(Number),
        departureTime: v.departureTime || undefined,
        maxCapacity: Number(v.maxCapacity),
        priceOverride: v.priceOverride === '' ? null : v.priceOverride,
      })
      onSaved(res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['tourPackageId', 'startDate', 'endDate', 'departureTime', 'maxCapacity', 'priceOverride'])
    }
  }
  return (
    <Modal
      title="Add many departures"
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="bulk-form" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Creating…' : 'Create departures'}
          </Btn>
        </>
      }
    >
      <form id="bulk-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
        <p className="text-sm text-slate-600 sm:col-span-2">Creates one departure per day in the range. Dates that already have a departure at this time are skipped.</p>
        <div className="sm:col-span-2">
          <FormAlert>{e.root?.message}</FormAlert>
        </div>
        <div className="sm:col-span-2">
          <Field label="Tour" htmlFor="b-tour" error={e.tourPackageId?.message}>
            <Select id="b-tour" className={inputCls(e.tourPackageId)} {...register('tourPackageId', { required: 'Choose a tour' })}>
              {tours.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="From" htmlFor="b-start" error={e.startDate?.message}>
          <DateInput id="b-start" min={tomorrow} className={inputCls(e.startDate)} {...register('startDate', { required: 'Choose a start date' })} />
        </Field>
        <Field label="To" htmlFor="b-end" error={e.endDate?.message}>
          <DateInput id="b-end" min={tomorrow} className={inputCls(e.endDate)} {...register('endDate', { required: 'Choose an end date', validate: (v, all) => v >= all.startDate || 'Must be on or after the start date' })} />
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1 text-sm font-medium text-slate-700">
            Days of the week <span className="font-normal text-slate-400">(none ticked = every day)</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((d, i) => (
              <label key={d} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm has-[:checked]:border-sea-500 has-[:checked]:bg-sea-50">
                <input type="checkbox" value={i} className="accent-sea-600" {...register('weekdays')} /> {d}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Pick-up time" htmlFor="b-time" optional error={e.departureTime?.message}>
          <input id="b-time" type="time" className={inputCls(e.departureTime)} {...register('departureTime', TIME_RULE)} />
        </Field>
        <Field label="Seats per departure" htmlFor="b-cap" error={e.maxCapacity?.message}>
          <input id="b-cap" type="number" min={1} max={1000} className={inputCls(e.maxCapacity)} {...register('maxCapacity', { required: 'Enter the number of seats', min: { value: 1, message: 'At least 1' }, max: { value: 1000, message: 'At most 1000' } })} />
        </Field>
        <Field label="Price per person" htmlFor="b-price" optional error={e.priceOverride?.message} hint="Leave empty to use the tour's price.">
          <input id="b-price" inputMode="decimal" className={inputCls(e.priceOverride)} {...register('priceOverride', PRICE_RULE)} />
        </Field>
      </form>
    </Modal>
  )
}

function CancelForm({ schedule, onClose, onSaved }) {
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { reason: '' } })
  const onSubmit = async ({ reason }) => {
    try {
      const res = await api.post(`/admin/schedules/${schedule.id}/cancel`, reason.trim() ? { reason: reason.trim() } : {})
      onSaved(res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['reason'])
    }
  }
  return (
    <Modal
      title={`Cancel the ${formatDate(schedule.departureDate)} departure?`}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Keep it
          </Btn>
          <Btn variant="accent" type="submit" form="cancel-form" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Cancelling…' : 'Cancel departure'}
          </Btn>
        </>
      }
    >
      <form id="cancel-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormAlert>{formState.errors.root?.message}</FormAlert>
        {schedule.reservedSlots > 0 ? (
          <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900 ring-1 ring-rose-200">
            <strong>{schedule.reservedSlots} seat(s) are reserved.</strong> Every pending and confirmed reservation on this departure will be cancelled and the travelers emailed. Record any refunds afterwards.
          </p>
        ) : (
          <p className="text-sm text-slate-600">No one has reserved this departure yet.</p>
        )}
        <Field label="Reason (sent to travelers)" htmlFor="c-reason" optional error={formState.errors.reason?.message} hint="For example: bad weather advisory from the park.">
          <textarea id="c-reason" rows={2} className={inputCls(formState.errors.reason)} {...register('reason', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
        </Field>
      </form>
    </Modal>
  )
}

function RowMenu({ s, onEdit, onCancel, onComplete, onDelete }) {
  const [open, setOpen] = useState(false)
  const today = todayYmd()
  const items = [
    s.bookingCount > 0 && ['Print manifest', () => window.open(`${api.defaults.baseURL ?? '/api'}/admin/schedules/${s.id}/manifest`, '_blank', 'noopener')],
    ['OPEN', 'CLOSED'].includes(s.status) && ['Edit', onEdit],
    ['OPEN', 'CLOSED'].includes(s.status) && s.departureDate <= today && ['Mark completed', onComplete],
    ['OPEN', 'CLOSED'].includes(s.status) && ['Cancel departure', onCancel],
    s.bookingCount === 0 && ['Delete', onDelete],
  ].filter(Boolean)
  if (!items.length) return null
  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`Actions for ${formatDate(s.departureDate)}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-700">
        <MoreHorizontal size={18} aria-hidden />
      </button>
      {open && (
        <ul className="absolute right-0 z-20 mt-1 w-44 rounded-xl bg-white py-1 text-sm shadow-lg ring-1 ring-slate-200">
          {items.map(([label, fn]) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  fn(s)
                }}
                className={`block w-full px-4 py-2 text-left hover:bg-slate-50 ${label.startsWith('Cancel') || label === 'Delete' ? 'text-rose-700' : 'text-slate-700'}`}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function SchedulesPage() {
  usePageTitle('Schedules')
  const { notify } = useToast()
  const [filters, setFilters] = useUrlFilters(['view', 'tourPackageId', 'status', 'from', 'to', 'past', 'all'])
  const { data: tours } = useApi('/admin/tours', { limit: 100, status: 'ACTIVE' })
  const listView = filters.view === 'list'
  const params = { limit: 31, ...filters, ...(filters.past ? {} : { upcoming: true }), ...(filters.all ? { all: true } : {}) }
  delete params.past
  delete params.view
  const { data, meta, loading, error, reload } = useApi(listView ? '/admin/schedules' : null, params)
  const [modal, setModal] = useState(null)
  const close = () => setModal(null)
  const saved = (message) => {
    setModal(null)
    notify(message)
    reload()
  }
  const act = async (fn, okMessage) => {
    try {
      const res = await fn()
      notify(res.data.message || okMessage)
      reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }
  const dateInput = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sea-400 focus:ring-2 focus:ring-sea-100'

  return (
    <>
      <AdminHeader
        title="Schedules"
        subtitle="Tours set to run every day are open automatically. Use the calendar to switch dates off (or back on)."
        actions={
          <>
            <Btn variant="outline" onClick={() => setModal({ type: 'bulk' })} disabled={!tours?.length}>
              <CalendarRange size={16} aria-hidden /> Add many
            </Btn>
            <Btn onClick={() => setModal({ type: 'add' })} disabled={!tours?.length}>
              <CalendarPlus size={16} aria-hidden /> Add departure
            </Btn>
          </>
        }
      />
      <div className="mb-4 inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Schedules view">
        {[
          ['', 'Calendar', CalendarDays],
          ['list', 'Departure list', List],
        ].map(([v, label, Icon]) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={(filters.view ?? '') === v}
            onClick={() => setFilters({ view: v })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${(filters.view ?? '') === v ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
          >
            <Icon size={16} aria-hidden /> {label}
          </button>
        ))}
      </div>
      {!listView ? (
        <div className="max-w-5xl overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <AvailabilityCalendar tours={tours} />
        </div>
      ) : (
      <>
      <Panel padded={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <FilterSelect label="Tour" value={filters.tourPackageId} onChange={(tourPackageId) => setFilters({ tourPackageId })} options={(tours ?? []).map((t) => ({ value: String(t.id), label: t.title }))} />
          <FilterSelect label="Status" value={filters.status} onChange={(status) => setFilters({ status })} options={STATUSES} />
          <label className="flex items-center gap-2 text-sm">
            <span className="text-slate-500">From</span>
            <DateInput className={dateInput} value={filters.from ?? ''} onChange={(e) => setFilters({ from: e.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-slate-500">to</span>
            <DateInput className={dateInput} value={filters.to ?? ''} onChange={(e) => setFilters({ to: e.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="accent-sea-600" checked={Boolean(filters.past)} onChange={(e) => setFilters({ past: e.target.checked ? '1' : '' })} /> Include past dates
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600" title="Daily tours have a departure every day; normally only the ones with reservations are listed.">
            <input type="checkbox" className="accent-sea-600" checked={Boolean(filters.all)} onChange={(e) => setFilters({ all: e.target.checked ? '1' : '' })} /> Show every daily departure
          </label>
        </div>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : (
          <Table
            caption="Departures"
            head={['Date', 'Tour', { label: 'Seats', className: 'text-right' }, 'Filled', { label: 'Price', className: 'text-right' }, 'Status', { label: <span className="sr-only">Actions</span> }]}
            empty={data?.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No departures match these filters. Daily departures without reservations are hidden unless you tick “Show every daily departure”.</p>}
          >
            {data?.map((s) => {
              const pct = s.maxCapacity ? Math.round((s.reservedSlots / s.maxCapacity) * 100) : 0
              return (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="block font-medium text-slate-800">{formatDate(s.departureDate, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                    <span className="block text-xs text-slate-500">{s.departureTime ? formatTime(s.departureTime) : 'No time set'}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {s.tourPackage?.title}
                    {s.notes && <span className="block text-xs text-slate-500">{s.notes}</span>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{s.maxCapacity}</td>
                  <td className="px-4 py-3">
                    <Link to={`/admin/reservations?scheduleId=${s.id}`} className="group block w-36" title="See reservations">
                      <span className="flex justify-between text-xs tabular-nums text-slate-600 group-hover:text-sea-700">
                        <span>{s.reservedSlots} reserved</span>
                        {s.overCapacityBy > 0 ? <span className="font-semibold text-rose-700">{s.overCapacityBy} over: transfer</span> : <span>{s.availableSlots} left</span>}
                      </span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                        <span className={`block h-full rounded-full ${s.isFull ? 'bg-rose-500' : 'bg-sea-500'}`} style={{ width: `${pct}%` }} />
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{s.priceOverride ? peso(s.priceOverride) : <span className="text-slate-400">Tour price</span>}</td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS_TONE[s.status]}>{s.overCapacityBy > 0 && s.status === 'OPEN' ? 'Over capacity' : s.isFull && s.status === 'OPEN' ? 'Full' : titleCase(s.status)}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <RowMenu
                      s={s}
                      onEdit={(x) => setModal({ type: 'edit', schedule: x })}
                      onCancel={(x) => setModal({ type: 'cancel', schedule: x })}
                      onComplete={(x) => act(() => api.post(`/admin/schedules/${x.id}/complete`), 'Departure marked completed')}
                      onDelete={(x) => window.confirm(`Delete the ${formatDate(x.departureDate)} departure?`) && act(() => api.delete(`/admin/schedules/${x.id}`), 'Departure deleted')}
                    />
                  </td>
                </tr>
              )
            })}
          </Table>
        )}
      </Panel>
      {meta && <p className="mt-3 text-sm text-slate-500">{meta.total} departure(s)</p>}
      <Pagination page={meta?.page ?? 1} totalPages={meta?.totalPages} onChange={(page) => setFilters({ page })} />
      </>
      )}

      {modal?.type === 'add' && <ScheduleForm tours={tours} onClose={close} onSaved={saved} />}
      {modal?.type === 'edit' && <ScheduleForm tours={tours ?? []} schedule={modal.schedule} onClose={close} onSaved={saved} />}
      {modal?.type === 'bulk' && <BulkForm tours={tours} onClose={close} onSaved={saved} />}
      {modal?.type === 'cancel' && <CancelForm schedule={modal.schedule} onClose={close} onSaved={saved} />}
    </>
  )
}
