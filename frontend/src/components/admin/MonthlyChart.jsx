import { useState } from 'react'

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

/**
 * Single-series column chart for the last 12 months (one hue, so no legend; the title names it).
 * Hover or focus a column for its value; "Show table" gives the same numbers as text.
 */
export default function MonthlyChart({ data, valueKey, format = (v) => v, label, integer = false }) {
  const [active, setActive] = useState(null)
  const [asTable, setAsTable] = useState(false)
  const values = data.map((d) => Number(d[valueKey]) || 0)
  const max = niceMax(Math.max(...values), integer)
  const W = 720
  const H = 240
  const pad = { l: 56, r: 12, t: 16, b: 28 }
  const band = (W - pad.l - pad.r) / data.length
  const barW = Math.min(24, band * 0.6)
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - Math.max(0, v) / max)
  const peak = values.indexOf(Math.max(...values))

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button type="button" onClick={() => setAsTable((v) => !v)} className="text-xs font-semibold text-sea-700 hover:underline" aria-pressed={asTable}>
          {asTable ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {asTable ? (
        <table className="w-full text-sm">
          <caption className="sr-only">{label} by month</caption>
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
              <th scope="col" className="py-2">Month</th>
              <th scope="col" className="py-2 text-right">{label}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.map((d, i) => (
              <tr key={d.month}>
                <td className="py-1.5">{monthLabel(d.month, true)}</td>
                <td className="py-1.5 text-right tabular-nums">{format(values[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${label} for the last 12 months. Use Show table for the numbers.`}>
            {[0, 1, 2, 3, 4].map((k) => {
              const v = (max / 4) * k
              return (
                <g key={k}>
                  <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeWidth="1" />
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
              const r = Math.min(4, h)
              const x0 = cx - barW / 2
              const path = h > 0 ? `M${x0},${H - pad.b} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + barW - r} Q${x0 + barW},${top} ${x0 + barW},${top + r} V${H - pad.b} Z` : null
              return (
                <g key={d.month}>
                  {path && <path d={path} fill={active === i ? '#0369a1' : '#0277b6'} />}
                  {i === peak && v > 0 && (
                    <text x={cx} y={top - 6} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold tabular-nums">
                      {format(v)}
                    </text>
                  )}
                  <text x={cx} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[11px]">
                    {monthLabel(d.month)}
                  </text>
                  {/* Hit target: the whole column band, bigger than the bar. */}
                  <rect
                    x={pad.l + band * i}
                    y={pad.t}
                    width={band}
                    height={H - pad.t - pad.b}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${monthLabel(d.month, true)}: ${format(v)}`}
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className="cursor-default outline-none focus-visible:stroke-sea-500"
                  />
                </g>
              )
            })}
          </svg>
          {active !== null && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-lg bg-brand-900 px-3 py-2 text-xs text-white shadow-lg"
              style={{ left: `${((pad.l + band * active + band / 2) / W) * 100}%`, top: `${(y(values[active]) / H) * 100}%`, marginTop: -8 }}
              role="status"
            >
              <p className="font-semibold">{monthLabel(data[active].month, true)}</p>
              <p className="tabular-nums">
                {label}: {format(values[active])}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
