import { Car } from 'lucide-react'
import { peso } from '../../lib/format'
import { vehiclesOf } from '../../lib/tourType'

/** A private group's vehicle: each one price for the whole vehicle, whatever the group size. */
export default function VehiclePicker({ tour, value, onChange, invalid = false }) {
  const vehicles = vehiclesOf(tour)
  if (!vehicles.length) return null
  return (
    <div role="radiogroup" aria-label="Vehicle" className="grid gap-2">
      {vehicles.map((v) => {
        const checked = value === v.id
        return (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(v.id)}
            className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2.5 text-left transition ${
              checked ? 'border-sea-500 bg-sea-50' : invalid ? 'border-rose-300 bg-rose-50/50 hover:border-sea-400' : 'border-slate-300 bg-white hover:border-sea-400 hover:bg-sea-50/40'
            }`}
          >
            <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 ${checked ? 'border-sea-600' : 'border-slate-400'}`} aria-hidden>
              {checked && <span className="h-2 w-2 rounded-full bg-sea-600" />}
            </span>
            <Car size={16} className="shrink-0 text-brand-700" aria-hidden />
            <span className="min-w-0 flex-1 text-sm font-semibold text-brand-700">{v.name}</span>
            <span className="shrink-0 text-right text-xs text-slate-500">
              <strong className="text-sm text-brand-700">{peso(v.price)}</strong>
              <span className="block">whole vehicle</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
