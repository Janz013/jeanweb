import DateInput from '../ui/DateInput'
import Select from '../ui/Select'

// On phones the label sits above a full-width control, so filters line up in a neat grid.
const wrapCls = 'flex min-w-0 flex-col gap-1 text-sm sm:flex-row sm:items-center sm:gap-2'
const labelCls = 'text-xs font-medium text-slate-500 max-sm:first-letter:uppercase'
const fieldCls = 'rounded-lg border border-slate-300 bg-white py-2 text-sm text-slate-700 outline-none transition focus:border-sea-400 focus:ring-2 focus:ring-sea-100 max-sm:w-full max-sm:py-2.5'

export default function FilterSelect({ label, value = '', onChange, options, allLabel = 'All' }) {
  return (
    <label className={wrapCls}>
      <span className={labelCls}>{label}</span>
      <Select value={value} onChange={(e) => onChange(e.target.value)} className={`${fieldCls} pl-3 pr-8 max-sm:pr-3`}>
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </label>
  )
}

/** A date filter that lines up with FilterSelect. */
export function FilterDate({ label, value = '', onChange, max }) {
  return (
    <label className={wrapCls}>
      <span className={labelCls}>{label}</span>
      <DateInput className={`${fieldCls} px-3 max-sm:px-2.5`} value={value} max={max} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** The sections of a page as one dropdown, for screens too narrow to show them side by side. options: [[value, label]] */
export function SectionSelect({ label, value, onChange, options }) {
  return (
    <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold text-brand-800 outline-none focus:border-sea-400 focus:ring-2 focus:ring-sea-100 lg:hidden">
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </Select>
  )
}
