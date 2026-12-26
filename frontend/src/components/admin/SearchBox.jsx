import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'

/** Search input that reports after typing stops (300 ms). */
export default function SearchBox({ value = '', onChange, placeholder = 'Search…', label = 'Search' }) {
  const [text, setText] = useState(value)
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setText(value)
  }
  useEffect(() => {
    if (text === value) return
    const t = setTimeout(() => onChange(text.trim()), 300)
    return () => clearTimeout(t)
  }, [text, value, onChange])
  return (
    <label className="relative block min-w-0 flex-1 sm:min-w-[220px]">
      <span className="sr-only">{label}</span>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
      <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-base text-slate-700 sm:py-2 sm:text-sm shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-sea-400 focus:ring-2 focus:ring-sea-100" />
    </label>
  )
}
