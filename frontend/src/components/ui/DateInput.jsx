import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { labelTextFor, placePopup, popupCls, setNativeValue, triggerBase, usePopupDismiss } from './popover'

const pad = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parse = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '')
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null
}
const addDays = (s, n) => {
  const d = parse(s)
  d.setDate(d.getDate() + n)
  return ymd(d)
}
const addMonths = (s, n) => {
  const d = parse(s)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  return ymd(d)
}
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const pretty = (s) => parse(s)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) ?? ''

/**
 * Drop-in replacement for <input type="date">: same props (value/onChange or register(), min, max,
 * disabled), the value stays YYYY-MM-DD. Shows a formatted date and opens a calendar.
 */
export default function DateInput({ className = '', disabled, ref, onChange, onBlur, min, max, placeholder = 'Pick a date', 'aria-label': ariaLabel, 'aria-invalid': ariaInvalid, ...native }) {
  const inRef = useRef(null)
  const btnRef = useRef(null)
  const textRef = useRef(null)
  const wrapRef = useRef(null)
  const popRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [focus, setFocus] = useState('')
  const [style, setStyle] = useState(null)
  const today = ymd(new Date())

  const setRefs = (el) => {
    inRef.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) ref.current = el
  }
  const sync = () => {
    const el = inRef.current
    if (!el || !textRef.current) return
    textRef.current.textContent = pretty(el.value) || placeholder
    textRef.current.classList.toggle('text-slate-400', !el.value)
    if (!ariaLabel && btnRef.current) btnRef.current.setAttribute('aria-label', `${labelTextFor(el, wrapRef.current) || 'Date'}: ${pretty(el.value) || 'not set'}`)
  }
  useLayoutEffect(sync)

  const allowed = (s) => (!min || s >= min) && (!max || s <= max)
  const clamp = (s) => (min && s < min ? min : max && s > max ? max : s)

  const openCal = () => {
    if (disabled) return
    const v = inRef.current?.value ?? ''
    setCurrent(v)
    setFocus(clamp(v || today))
    setStyle(placePopup(btnRef.current, { width: 296, height: 360 }))
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) btnRef.current?.focus()
  }
  usePopupDismiss(open, () => close(false), btnRef, popRef)

  // Move keyboard focus to the highlighted day while the calendar is open.
  useEffect(() => {
    if (open && focus) popRef.current?.querySelector(`[data-day="${focus}"]`)?.focus()
  }, [open, focus])

  const choose = (s) => {
    if (s && !allowed(s)) return
    if (inRef.current.value !== s) setNativeValue(inRef.current, s)
    sync()
    close()
  }

  const onDayKey = (e) => {
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (steps[e.key]) {
      e.preventDefault()
      setFocus((f) => clamp(addDays(f, steps[e.key])))
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault()
      setFocus((f) => clamp(addMonths(f, e.key === 'PageUp' ? -1 : 1)))
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      setFocus((f) => {
        const d = parse(f)
        return clamp(ymd(new Date(d.getFullYear(), d.getMonth(), e.key === 'Home' ? 1 : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())))
      })
    }
  }
  const onPopKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    }
  }

  let grid = null
  if (open) {
    const f = parse(focus)
    const first = new Date(f.getFullYear(), f.getMonth(), 1)
    const start = new Date(first)
    start.setDate(1 - first.getDay())
    const days = Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      return { s: ymd(d), n: d.getDate(), inMonth: d.getMonth() === f.getMonth() }
    })
    const monthLabel = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    const prevOk = !min || ymd(new Date(f.getFullYear(), f.getMonth(), 0)) >= min
    const nextOk = !max || ymd(new Date(f.getFullYear(), f.getMonth() + 1, 1)) <= max
    const navBtn = 'rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-brand-700 disabled:pointer-events-none disabled:opacity-30'
    grid = (
      <div ref={popRef} role="dialog" aria-label="Choose a date" style={{ ...style, width: 296, maxHeight: undefined }} className={`${popupCls} p-3`} onKeyDown={onPopKey}>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" className={navBtn} disabled={!prevOk} onClick={() => setFocus(clamp(addMonths(focus, -1)))} aria-label="Previous month">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <p className="text-sm font-semibold text-slate-800" aria-live="polite">
            {monthLabel}
          </p>
          <button type="button" className={navBtn} disabled={!nextOk} onClick={() => setFocus(clamp(addMonths(focus, 1)))} aria-label="Next month">
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center" role="grid">
          {WEEKDAYS.map((w) => (
            <span key={w} className="pb-1 text-[11px] font-semibold uppercase text-slate-400" aria-hidden>
              {w}
            </span>
          ))}
          {days.map(({ s, n, inMonth }) => {
            const ok = allowed(s)
            const sel = s === current
            return (
              <button
                key={s}
                type="button"
                data-day={s}
                tabIndex={s === focus ? 0 : -1}
                disabled={!ok}
                aria-pressed={sel}
                aria-label={parse(s).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                onClick={() => choose(s)}
                onKeyDown={onDayKey}
                className={`relative h-9 rounded-lg text-sm tabular-nums outline-none transition focus-visible:ring-2 focus-visible:ring-sea-400 disabled:cursor-not-allowed disabled:text-slate-300 disabled:line-through disabled:decoration-slate-200 ${
                  sel ? 'bg-brand-700 font-semibold text-white shadow-sm' : ok ? `${inMonth ? 'text-slate-700' : 'text-slate-400'} hover:bg-sea-50 hover:text-brand-800` : ''
                } ${s === today && !sel ? 'font-semibold text-sea-700 after:absolute after:bottom-1 after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-sea-500' : ''}`}
              >
                {n}
              </button>
            )
          })}
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
          <button type="button" onClick={() => choose('')} className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-accent-700" hidden={native.required}>
            Clear
          </button>
          <button type="button" disabled={!allowed(today)} onClick={() => choose(today)} className="ml-auto rounded-lg px-2 py-1 text-xs font-semibold text-sea-700 hover:bg-sea-50 disabled:opacity-30">
            Today
          </button>
        </div>
      </div>
    )
  }

  return (
    <span ref={wrapRef} className="contents">
      <input
        ref={setRefs}
        type="date"
        {...native}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => {
          onChange?.(e)
          sync()
        }}
        onBlur={onBlur}
        onFocus={() => btnRef.current?.focus()}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />
      <span
        ref={btnRef}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-disabled={disabled || undefined}
        aria-invalid={ariaInvalid}
        aria-label={ariaLabel}
        onClick={(e) => {
          e.preventDefault()
          if (open) close()
          else openCal()
        }}
        onKeyDown={(e) => {
          if (!open && ['Enter', ' ', 'ArrowDown'].includes(e.key)) {
            e.preventDefault()
            openCal()
          }
        }}
        onBlur={() => !open && inRef.current && onBlur?.({ target: inRef.current, type: 'blur' })}
        className={`${triggerBase} ${className} ${open ? 'border-sea-400 ring-2 ring-sea-100' : ''}`}
      >
        <CalendarDays size={16} className={`shrink-0 ${open ? 'text-sea-600' : 'text-slate-400'}`} aria-hidden />
        <span ref={textRef} className="min-w-0 flex-1 truncate whitespace-nowrap" />
      </span>
      {open && createPortal(grid, document.body)}
    </span>
  )
}
