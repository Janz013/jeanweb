import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { todayYmd } from '../../lib/dates'
import { formatTime } from '../../lib/format'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const monthOf = (ymd) => ymd.slice(0, 7)
const shiftMonth = (ym, n) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
}
const monthLabel = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
const longDate = (ymd) => new Date(`${ymd}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

/**
 * Month calendar of bookable departures (for tours that run every day there can be months of them).
 * Days with a departure can be picked; if a day has more than one pick-up time, the times show below.
 */
export default function DepartureCalendar({ schedules, selectedId, onSelect, label = 'Departure dates' }) {
  const byDate = useMemo(() => {
    const m = new Map()
    for (const s of schedules) m.set(s.departureDate, [...(m.get(s.departureDate) ?? []), s])
    return m
  }, [schedules])
  const selected = schedules.find((s) => s.id === selectedId)
  const first = schedules[0]?.departureDate
  const last = schedules.at(-1)?.departureDate
  const [month, setMonth] = useState(monthOf(selected?.departureDate ?? first ?? todayYmd()))
  const today = todayYmd()

  const cells = useMemo(() => {
    const start = new Date(`${month}-01T00:00:00`)
    const out = Array.from({ length: start.getDay() }, () => null)
    const daysIn = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()
    for (let d = 1; d <= daysIn; d++) out.push(`${month}-${String(d).padStart(2, '0')}`)
    // Weeks that are already over are dropped, so the calendar stays short.
    const weeks = []
    for (let i = 0; i < out.length; i += 7) weeks.push(out.slice(i, i + 7))
    const firstLive = weeks.findIndex((w) => w.some((d) => d && d >= today))
    return (firstLive > 0 ? weeks.slice(firstLive) : weeks).flat()
  }, [month, today])

  if (!first) return null
  const canPrev = month > monthOf(first)
  const canNext = month < monthOf(last)
  const sameDay = selected ? byDate.get(selected.departureDate) ?? [] : []

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <button type="button" onClick={() => setMonth((m) => shiftMonth(m, -1))} disabled={!canPrev} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-700 disabled:invisible" aria-label="Previous month">
          <ChevronLeft size={18} aria-hidden />
        </button>
        <p className="text-sm font-bold text-brand-800" aria-live="polite">
          {monthLabel(month)}
        </p>
        <button type="button" onClick={() => setMonth((m) => shiftMonth(m, 1))} disabled={!canNext} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-700 disabled:invisible" aria-label="Next month">
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1" role="radiogroup" aria-label={label}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="pb-0.5 text-center text-xs font-semibold text-slate-500" aria-hidden>
            {w}
          </span>
        ))}
        {cells.map((ymd, i) => {
          if (!ymd) return <span key={`b${i}`} aria-hidden />
          const day = Number(ymd.slice(8))
          const options = byDate.get(ymd)
          if (!options)
            return (
              <span key={ymd} className={`grid h-9 place-items-center rounded-lg text-sm ${ymd < today ? 'text-slate-400' : 'text-slate-400 line-through decoration-slate-400'}`} aria-hidden>
                {day}
              </span>
            )
          const isSel = selected?.departureDate === ymd
          return (
            <button
              key={ymd}
              type="button"
              role="radio"
              aria-checked={isSel}
              aria-label={`${longDate(ymd)}${options[0].departureTime ? `, pick-up ${formatTime(options[0].departureTime)}` : ''}`}
              onClick={() => onSelect((isSel ? selected : options[0]).id)}
              className={`grid h-9 place-items-center rounded-lg text-sm font-semibold transition ${
                isSel ? 'bg-sea-600 text-white shadow-md shadow-sea-600/30' : 'bg-sea-50 text-brand-700 ring-1 ring-sea-100 hover:bg-sea-100 hover:ring-sea-300'
              }`}
            >
              {day}
            </button>
          )
        })}
      </div>
      <p className="mt-2 flex items-center gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-sea-50 ring-1 ring-sea-300" aria-hidden /> Available</span>
        <span className="flex items-center gap-1.5"><span className="text-slate-400 line-through decoration-slate-400">12</span> Not available</span>
      </p>
      {sameDay.length > 1 && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-semibold text-slate-600">Pick-up time</p>
          <div className="flex flex-wrap gap-2">
            {sameDay.map((s) => (
              <button key={s.id} type="button" onClick={() => onSelect(s.id)} aria-pressed={s.id === selectedId} className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${s.id === selectedId ? 'border-sea-500 bg-sea-50 text-sea-800' : 'border-slate-200 text-slate-600 hover:border-sea-300'}`}>
                {s.departureTime ? formatTime(s.departureTime) : 'No time set'}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
