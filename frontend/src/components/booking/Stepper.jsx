import { Check } from 'lucide-react'

/** Progress list for the reservation steps. `current` is 0-based. */
export default function Stepper({ steps, current }) {
  return (
    <nav aria-label="Reservation progress">
      <ol className="flex items-center gap-1 sm:gap-2">
        {steps.map((label, i) => {
          const done = i < current
          const active = i === current
          return (
            <li key={label} className="flex flex-1 items-center gap-1 sm:gap-2" aria-current={active ? 'step' : undefined}>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  done ? 'bg-sea-500 text-white' : active ? 'bg-brand-700 text-white ring-4 ring-brand-100' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {done ? <Check size={16} aria-hidden /> : i + 1}
              </span>
              <span className={`hidden text-xs font-medium lg:inline ${active ? 'text-brand-700' : 'text-slate-500'}`}>{label}</span>
              <span className="sr-only">{done ? ' (done)' : active ? ' (current step)' : ''}</span>
              {i < steps.length - 1 && <span className={`h-0.5 flex-1 rounded ${done ? 'bg-sea-400' : 'bg-slate-200'}`} aria-hidden />}
            </li>
          )
        })}
      </ol>
      <p className="mt-3 text-sm text-slate-500 lg:hidden">
        Step {current + 1} of {steps.length}: <span className="font-semibold text-brand-700">{steps[current]}</span>
      </p>
    </nav>
  )
}
