import { Link } from 'react-router-dom'
import { useWatch } from 'react-hook-form'
import { Archive, ChevronLeft, CircleCheck, Eye, EyeOff, Star } from 'lucide-react'

/* Building blocks for the "add / edit" pages (tours, destinations). */

const TONE = {
  brand: 'from-brand-500 to-brand-700 shadow-brand-700/25',
  sea: 'from-sea-400 to-sea-600 shadow-sea-600/25',
  accent: 'from-accent-400 to-accent-600 shadow-accent-600/25',
  amber: 'from-amber-400 to-orange-500 shadow-orange-500/25',
  slate: 'from-slate-400 to-slate-600 shadow-slate-600/25',
}

/** Dark banner at the top of an editor: icon, title, short explanation and actions. */
export function EditorHero({ icon: Icon, eyebrow, title, subtitle, back, actions }) {
  return (
    <div className="relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-800 via-brand-900 to-brand-950 px-5 py-6 text-white shadow-lg shadow-brand-900/20 sm:px-7 sm:py-7">
      <span className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-sea-400/20 blur-2xl" aria-hidden />
      <span className="pointer-events-none absolute -bottom-24 right-40 h-56 w-56 rounded-full bg-accent-400/10 blur-2xl" aria-hidden />
      {back && (
        <Link to={back.to} className="relative mb-4 inline-flex items-center gap-1 rounded-md text-xs font-semibold text-brand-200 transition hover:text-white">
          <ChevronLeft size={15} aria-hidden /> {back.label}
        </Link>
      )}
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          {Icon && (
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/10 text-sea-300 ring-1 ring-white/20 backdrop-blur">
              <Icon size={24} aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            {eyebrow && <p className="text-xs font-semibold uppercase tracking-wider text-sea-300">{eyebrow}</p>}
            <h1 className="truncate text-xl font-bold tracking-tight text-white sm:text-2xl">{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm text-brand-200">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  )
}

/** A form section: coloured icon, title, one-line explanation. `id` lets the checklist link to it. */
export function Section({ id, icon: Icon, tone = 'brand', title, description, actions, children }) {
  return (
    <section id={id} className="scroll-mt-20 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 to-white px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {Icon && (
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md ${TONE[tone]}`}>
              <Icon size={18} aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="font-sans text-[15px] font-semibold text-slate-900">{title}</h2>
            {description && <p className="text-xs text-slate-500">{description}</p>}
          </div>
        </div>
        {actions}
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  )
}

/** Dashed placeholder for an empty list, with an optional button. */
export function EmptyHint({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-6 py-8 text-center">
      {Icon && (
        <span className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
          <Icon size={20} aria-hidden />
        </span>
      )}
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      {text && <p className="mt-1 max-w-md text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** "Ready to publish" list in the side column. items: [{ label, done, href }] */
export function EditorChecklist({ items }) {
  const done = items.filter((i) => i.done).length
  const pct = Math.round((done / items.length) * 100)
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold text-slate-900">Checklist</p>
        <p className="text-xs font-semibold tabular-nums text-slate-500">
          {done}/{items.length}
        </p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Checklist progress">
        <div className="h-full rounded-full bg-gradient-to-r from-sea-400 to-accent-500 transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <ul className="mt-4 space-y-1">
        {items.map((i) => (
          <li key={i.label}>
            <a href={i.href} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-slate-600 transition hover:bg-slate-50 hover:text-slate-900">
              {i.done ? (
                <CircleCheck size={17} className="shrink-0 text-accent-600" aria-hidden />
              ) : (
                <span className="h-[15px] w-[15px] shrink-0 rounded-full border-2 border-slate-300" aria-hidden />
              )}
              <span className={i.done ? 'text-slate-400 line-through decoration-slate-300' : ''}>{i.label}</span>
              {i.optional && !i.done && <span className="ml-auto text-[11px] text-slate-400">optional</span>}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

const STATUSES = {
  ACTIVE: { icon: Eye, tone: 'peer-checked:border-accent-500 peer-checked:bg-accent-50 peer-checked:ring-accent-200', dot: 'text-accent-600' },
  INACTIVE: { icon: EyeOff, tone: 'peer-checked:border-amber-400 peer-checked:bg-amber-50 peer-checked:ring-amber-200', dot: 'text-amber-600' },
  ARCHIVED: { icon: Archive, tone: 'peer-checked:border-slate-400 peer-checked:bg-slate-100 peer-checked:ring-slate-200', dot: 'text-slate-500' },
}

/** Status as three cards instead of a dropdown. options: [{ value, label, text }] */
export function StatusPicker({ name, register, options, legend = 'Status' }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-slate-700">{legend}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map((o) => {
          const s = STATUSES[o.value]
          return (
            <label key={o.value} className="relative cursor-pointer">
              <input type="radio" value={o.value} className="peer sr-only" {...register(name)} />
              <span className={`flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 ring-2 ring-transparent transition hover:border-slate-300 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sea-500 ${s.tone}`}>
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <s.icon size={16} className={s.dot} aria-hidden /> {o.label}
                </span>
                <span className="mt-1 text-xs text-slate-500">{o.text}</span>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/** On/off switch for "Feature on the home page". */
export function FeatureToggle({ register, name = 'isFeatured', label = 'Feature on the home page', text, icon: Icon = Star, iconCls = 'text-amber-500' }) {
  return (
    <label className="flex cursor-pointer items-start gap-4 rounded-xl border border-slate-200 p-4 transition hover:border-slate-300">
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" className="peer sr-only" {...register(name)} />
        <span className="h-6 w-11 rounded-full bg-slate-200 transition peer-checked:bg-accent-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sea-500" aria-hidden />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" aria-hidden />
      </span>
      <span>
        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <Icon size={15} className={iconCls} aria-hidden /> {label}
        </span>
        {text && <span className="mt-0.5 block text-xs text-slate-500">{text}</span>}
      </span>
    </label>
  )
}

/** "123/500" under a text box; only this re-renders while typing. */
export function CharCount({ control, name, max }) {
  const value = useWatch({ control, name }) ?? ''
  return (
    <span className={`tabular-nums ${value.length > max ? 'font-semibold text-rose-700' : ''}`}>
      {value.length}/{max}
    </span>
  )
}
