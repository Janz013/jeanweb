import Select from '../ui/Select'
export default function FilterSelect({ label, value = '', onChange, options, allLabel = 'All' }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <Select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-sm text-slate-700 shadow-sm outline-none transition hover:border-slate-300 focus:border-sea-400 focus:ring-2 focus:ring-sea-100">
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
