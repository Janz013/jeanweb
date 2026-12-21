import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarCheck, CalendarX, ChevronLeft, ChevronRight, Users, X } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import { useToast } from '../../context/toast'
import { addDaysYmd, todayYmd } from '../../lib/dates'
import { formatTime } from '../../lib/format'
import { ErrorState } from '../ui/States'
import { Btn } from './ui'
import FilterSelect from './FilterSelect'
import { useConfirm } from '../../context/confirm'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const monthLabel = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
const shiftMonth = (ym, n) => {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}
const longDate = (ymd) => new Date(`${ymd}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

/** What one day looks like for a single tour: open / closed / cancelled / none. */
function dayState(rows) {
  if (rows.some((r) => r.status === 'OPEN')) return 'open'
  if (rows.some((r) => r.status === 'CLOSED')) return 'closed'
  if (rows.some((r) => r.status === 'CANCELLED')) return 'cancelled'
  if (rows.some((r) => r.status === 'COMPLETED')) return 'completed'
  return 'none'
}

const CELL = {
  open: 'border-accent-200 bg-accent-50/70 hover:border-accent-400',
  closed: 'border-slate-200 bg-[repeating-linear-gradient(135deg,#f1f5f9_0_6px,#e2e8f0_6px_12px)] hover:border-slate-400',
  cancelled: 'border-rose-200 bg-rose-50 hover:border-rose-300',
  completed: 'border-slate-200 bg-slate-50',
  none: 'border-dashed border-slate-200 bg-white hover:border-slate-400',
  mixed: 'border-amber-200 bg-amber-50/70 hover:border-amber-400',
}
const LABEL = { open: 'Open', closed: 'Closed', cancelled: 'Cancelled', completed: 'Done', none: 'Not offered' }

/**
 * Month calendar for switching departure dates on and off. Daily tours are open every day automatically;
 * staff select days (click, or shift-click for a range) and mark them available or unavailable.
 * With "All tours" the change applies to every active tour (e.g. a typhoon or a holiday).
 */
export default function AvailabilityCalendar({ tours }) {
  const confirm = useConfirm()
  const { notify } = useToast()
  const today = todayYmd()
  const [tourId, setTourId] = useState('')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [selected, setSelected] = useState([])
  const [anchor, setAnchor] = useState(null)
  const [busy, setBusy] = useState(false)
  const { data, loading, error, reload } = useApi('/admin/schedules/calendar', { month, ...(tourId && { tourPackageId: tourId }) })
  const activeTours = tours ?? []

  const byDate = useMemo(() => {
    const m = new Map()
    for (const r of data ?? []) m.set(r.date, [...(m.get(r.date) ?? []), r])
    return m
  }, [data])

  // Grid: blank cells before the 1st, then every day of the month.
  const days = useMemo(() => {
    const first = `${month}-01`
    const lead = new Date(`${first}T00:00:00`).getDay()
    const out = Array.from({ length: lead }, () => null)
    for (let d = first; d.startsWith(month); d = addDaysYmd(d, 1)) out.push(d)
    return out
  }, [month])

  const summary = (ymd) => {
    const rows = byDate.get(ymd) ?? []
    const travelers = rows.reduce((n, r) => n + (r.status === 'OPEN' || r.status === 'CLOSED' ? r.travelers : 0), 0)
    const reservations = rows.reduce((n, r) => n + r.reservations, 0)
    if (tourId) return { state: dayState(rows), rows, travelers, reservations, time: rows.find((r) => r.status === 'OPEN')?.departureTime }
    const open = new Set(rows.filter((r) => r.status === 'OPEN').map((r) => r.tourPackageId)).size
    const total = activeTours.length
    const state = open === 0 ? (rows.some((r) => r.status === 'CLOSED') ? 'closed' : 'none') : open >= total ? 'open' : 'mixed'
    return { state, rows, travelers, reservations, open, total }
  }

  const changeView = (fn) => {
    fn()
    setSelected([])
    setAnchor(null)
  }

  const pick = (ymd, e) => {
    if (ymd <= today) return
    if (e.shiftKey && anchor) {
      const [a, b] = anchor < ymd ? [anchor, ymd] : [ymd, anchor]
      const range = []
      for (let d = a; d <= b; d = addDaysYmd(d, 1)) if (d > today) range.push(d)
      setSelected((s) => [...new Set([...s, ...range])].sort())
    } else {
      setSelected((s) => (s.includes(ymd) ? s.filter((d) => d !== ymd) : [...s, ymd].sort()))
    }
    setAnchor(ymd)
  }

  const apply = async (available) => {
    if (!selected.length) return
    const scope = tourId ? activeTours.find((t) => String(t.id) === tourId)?.title ?? 'this tour' : 'every active tour'
    if (!available && !tourId && !(await confirm({ title: `Close ${selected.length} date(s) for ${scope}?`, message: 'Existing reservations stay; no new ones can be made on those days.', confirmLabel: 'Close dates', cancelLabel: 'Keep open' }))) return
    setBusy(true)
    try {
      const res = await api.post('/admin/schedules/availability', { tourPackageId: tourId ? Number(tourId) : null, dates: selected, available })
      const { withReservations } = res.data.data
      notify(
        `${selected.length} date(s) marked ${available ? 'available' : 'unavailable'} for ${scope}.` +
          (withReservations ? ` ${withReservations} of them already had reservations: those stay, contact the guests if the trip will not run.` : ''),
      )
      setSelected([])
      setAnchor(null)
      reload()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const single = selected.length === 1 ? summary(selected[0]) : null
  // Month totals for the side panel (future days only).
  const totals = days.reduce(
    (t, d) => {
      if (!d || d <= today) return t
      const s = summary(d)
      t[s.state] = (t[s.state] ?? 0) + 1
      t.travelers += s.travelers
      return t
    },
    { travelers: 0 },
  )
  const dot = { open: 'bg-accent-500', mixed: 'bg-amber-500', closed: 'bg-slate-400', cancelled: 'bg-rose-500', completed: 'bg-slate-300', none: '' }

  return (
    <div className="grid lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
      {/* Small month grid */}
      <div className="border-b border-slate-100 p-4 lg:border-b-0 lg:border-r">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" onClick={() => changeView(() => setMonth((m) => shiftMonth(m, -1)))} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-700" aria-label="Previous month">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <div className="text-center">
            <p className="text-sm font-semibold text-slate-800" aria-live="polite">
              {monthLabel(month)}
            </p>
            {month !== today.slice(0, 7) && (
              <button type="button" onClick={() => changeView(() => setMonth(today.slice(0, 7)))} className="text-xs font-semibold text-sea-700 hover:underline">
                Back to this month
              </button>
            )}
          </div>
          <button type="button" onClick={() => changeView(() => setMonth((m) => shiftMonth(m, 1)))} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-700" aria-label="Next month">
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        {error ? (
          <ErrorState error={error} onRetry={reload} className="my-6" />
        ) : (
          <div className={`grid grid-cols-7 gap-1 transition-opacity ${loading ? 'opacity-50' : ''}`} role="grid" aria-label={`Departures in ${monthLabel(month)}`}>
            {WEEKDAYS.map((w) => (
              <p key={w} className="pb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {w.slice(0, 2)}
              </p>
            ))}
            {days.map((ymd, i) => {
              if (!ymd) return <span key={`b${i}`} aria-hidden />
              const s = summary(ymd)
              const past = ymd <= today
              const isSel = selected.includes(ymd)
              const label = tourId ? LABEL[s.state] : s.state === 'mixed' ? `${s.open} of ${s.total} open` : s.state === 'open' ? 'All open' : LABEL[s.state]
              return (
                <button
                  key={ymd}
                  type="button"
                  onClick={(e) => pick(ymd, e)}
                  disabled={past}
                  aria-pressed={isSel}
                  aria-label={`${longDate(ymd)}: ${label}${s.reservations ? `, ${s.reservations} reservation(s)` : ''}`}
                  title={`${label}${s.time ? ` · ${formatTime(s.time)}` : ''}${s.travelers ? ` · ${s.travelers} traveler(s) booked` : ''}`}
                  className={`relative flex h-11 flex-col items-center justify-center rounded-lg border text-sm transition ${past && s.state === 'none' ? 'border-transparent' : CELL[s.state]} ${past ? 'cursor-default opacity-40' : ''} ${isSel ? 'z-10 ring-2 ring-sea-500 ring-offset-1' : ''}`}
                >
                  <span className={`font-semibold leading-none ${ymd === today ? 'text-brand-700 underline decoration-2 underline-offset-2' : 'text-slate-800'}`}>{Number(ymd.slice(8))}</span>
                  {dot[s.state] && !past && <span className={`mt-1 h-1.5 w-1.5 rounded-full ${dot[s.state]}`} aria-hidden />}
                  {s.travelers > 0 && (
                    <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-brand-700 px-1 text-center text-[9px] font-bold leading-4 text-white" aria-hidden>
                      {s.travelers}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Side panel: tour, selection and actions, legend, totals */}
      <div className="space-y-5 p-4 sm:p-5">
        <FilterSelect label="Tour" allLabel="All tours" value={tourId} onChange={(v) => changeView(() => setTourId(v))} options={activeTours.map((t) => ({ value: String(t.id), label: t.title }))} />

        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          {selected.length === 0 ? (
            <p className="text-sm text-slate-500">
              Click days on the calendar to select them (Shift+click for a range), then mark them available or unavailable {tourId ? 'for this tour' : 'for all tours'}.
            </p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800">
                  {selected.length === 1 ? longDate(selected[0]) : `${selected.length} days selected`}
                  <span className="block text-xs font-normal text-slate-500">{tourId ? 'for this tour' : 'for all tours'}</span>
                </p>
                <Btn variant="ghost" size="sm" onClick={() => setSelected([])} disabled={busy}>
                  <X size={14} aria-hidden /> Clear
                </Btn>
              </div>
              {selected.length > 1 && (
                <p className="mt-2 flex flex-wrap gap-1">
                  {selected.slice(0, 10).map((d) => (
                    <span key={d} className="rounded-md bg-white px-1.5 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200">
                      {longDate(d)}
                    </span>
                  ))}
                  {selected.length > 10 && <span className="px-1 text-xs text-slate-500">+{selected.length - 10} more</span>}
                </p>
              )}
              {single?.reservations > 0 && (
                <Link to={`/admin/reservations?travelFrom=${selected[0]}&travelTo=${selected[0]}${tourId ? `&tourPackageId=${tourId}` : ''}`} className="mt-2 inline-block text-sm font-semibold text-sea-700 hover:underline">
                  See {single.reservations} reservation(s)
                </Link>
              )}
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Btn variant="outline" onClick={() => apply(false)} disabled={busy}>
                  <CalendarX size={16} aria-hidden /> Mark unavailable
                </Btn>
                <Btn variant="accent" onClick={() => apply(true)} disabled={busy}>
                  <CalendarCheck size={16} aria-hidden /> Mark available
                </Btn>
              </div>
            </>
          )}
        </div>

        <div className="grid gap-x-6 gap-y-2 text-xs text-slate-600 sm:grid-cols-2">
          <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-accent-500" aria-hidden /> Open for booking</span>
          {!tourId && <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden /> Some tours closed</span>}
          <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden /> Closed</span>
          <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full border border-dashed border-slate-400" aria-hidden /> Not offered</span>
          <span className="flex items-center gap-2"><span className="rounded-full bg-brand-700 px-1 text-[9px] font-bold leading-4 text-white" aria-hidden>3</span> Travelers booked</span>
        </div>

        <dl className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
          <div>
            <dt className="text-[11px] uppercase tracking-wide text-slate-500">Open days</dt>
            <dd className="text-lg font-bold tabular-nums text-accent-700">{(totals.open ?? 0) + (totals.mixed ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wide text-slate-500">Closed</dt>
            <dd className="text-lg font-bold tabular-nums text-slate-600">{totals.closed ?? 0}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wide text-slate-500">Travelers</dt>
            <dd className="flex items-center justify-center gap-1 text-lg font-bold tabular-nums text-brand-700">
              <Users size={15} aria-hidden /> {totals.travelers}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
