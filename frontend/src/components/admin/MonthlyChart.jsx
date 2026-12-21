import { useLayoutEffect, useRef, useState } from 'react'

const MONTH = new Intl.DateTimeFormat('en-PH', { month: 'short', timeZone: 'UTC' })
const MONTH_LONG = new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthLabel = (ym, long = false) => (long ? MONTH_LONG : MONTH).format(new Date(`${ym}-01T00:00:00Z`))

/** Rounded-up axis maximum with 4 even steps (1, 2, 2.5, 5 × 10^n). */
function niceMax(v, integer) {
  if (v <= 0 || (integer && v <= 4)) return 4
  const raw = v / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, ...(integer && mag < 10 ? [] : [2.5]), 5, 10].find((s) => s * mag >= raw) * mag
  return step * 4
}

/** The chart's width in CSS pixels, so its text stays the same size on a phone and a desktop. */
function useWidth(fallback) {
  const ref = useRef(null)
  const [width, setWidth] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const measure = () => el.clientWidth && setWidth(el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

/**
 * Single-series column chart for the last 12 months (one hue, so no legend; the title names it).
 * Hover or focus a column for its value. With `asTable` the same numbers show as a table; the
 * page puts the switch in the panel header. `current` ("2026-12") marks the month still running:
 * its column is lighter and its value reads "so far", so a short month never looks like a drop.
 */
export default function MonthlyChart({ data, valueKey, format = (v) => v, label, integer = false, asTable = false, current }) {
  const [active, setActive] = useState(null)
  const [ref, W] = useWidth(720)
  const values = data.map((d) => Number(d[valueKey]) || 0)
  const max = niceMax(Math.max(...values), integer)
  const narrow = W < 480
  const H = narrow ? 200 : 240
  const pad = { l: narrow ? 44 : 56, r: 4, t: 20, b: 28 }
  const band = (W - pad.l - pad.r) / Math.max(1, data.length)
  const barW = Math.min(28, band * 0.56)
  // On a phone, label every other month so the names never run into each other.
  const labelEvery = band < 30 ? 2 : 1
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - Math.max(0, v) / max)
  const peak = values.indexOf(Math.max(...values))
  const soFar = (i) => (data[i]?.month === current ? ' so far' : '')

  if (asTable)
    return (
      <table className="w-full text-sm">
        <caption className="sr-only">{label} by month</caption>
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
            <th scope="col" className="py-2 font-medium">Month</th>
            <th scope="col" className="py-2 text-right font-medium">{label}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.map((d, i) => (
            <tr key={d.month}>
              <td className="py-1.5 text-slate-700">{monthLabel(d.month, true)}</td>
              <td className="py-1.5 text-right tabular-nums text-slate-900">
                {format(values[i])}
                {soFar(i) && <span className="text-slate-500">{soFar(i)}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )

  return (
    <div ref={ref} className="relative">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-full" role="img" aria-label={`${label} for the last 12 months. Use Table for the numbers.`}>
        {[0, 1, 2, 3, 4].map((k) => {
          const v = (max / 4) * k
          return (
            <g key={k}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke={k === 0 ? '#cbd5e1' : '#eef2f6'} strokeWidth="1" />
              <text x={pad.l - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">
                {format(v)}
              </text>
            </g>
          )
        })}
        {data.map((d, i) => {
          const v = values[i]
          const cx = pad.l + band * i + band / 2
          const top = y(v)
          const h = H - pad.b - top
          const r = Math.min(3, h)
          const x0 = cx - barW / 2
          const path = h > 0 ? `M${x0},${H - pad.b} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + barW - r} Q${x0 + barW},${top} ${x0 + barW},${top + r} V${H - pad.b} Z` : null
          return (
            <g key={d.month}>
              {path && <path d={path} fill={d.month === current ? (active === i ? '#4ba3d4' : '#8cc4e6') : active === i ? '#075985' : '#0277b6'} />}
              {i === peak && v > 0 && active === null && (
                <text x={cx} y={top - 6} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold tabular-nums">
                  {format(v)}
                </text>
              )}
              {(i % labelEvery === (data.length - 1) % labelEvery || active === i) && (
                <text x={cx} y={H - 9} textAnchor="middle" className={`text-[11px] ${active === i ? 'fill-slate-900 font-semibold' : 'fill-slate-500'}`}>
                  {monthLabel(d.month)}
                </text>
              )}
              {/* Hit target: the whole column band, bigger than the bar. */}
              <rect
                x={pad.l + band * i}
                y={pad.t}
                width={band}
                height={H - pad.t - pad.b}
                rx="4"
                fill={active === i ? 'rgb(15 23 42 / 0.03)' : 'transparent'}
                tabIndex={0}
                aria-label={`${monthLabel(d.month, true)}: ${format(v)}${soFar(i)}`}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="cursor-default outline-none focus-visible:stroke-sea-500 focus-visible:stroke-2"
              />
            </g>
          )
        })}
      </svg>
      {active !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-brand-900 px-3 py-2 text-xs text-white shadow-lg"
          style={{ left: Math.min(Math.max(pad.l + band * active + band / 2, 70), W - 70), top: y(values[active]) - 8 }}
          role="status"
        >
          <p className="font-semibold">{monthLabel(data[active].month, true)}</p>
          <p className="tabular-nums">
            {label}: {format(values[active])}
            {soFar(active)}
          </p>
        </div>
      )}
    </div>
  )
}
