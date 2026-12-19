import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, X } from 'lucide-react'

export function AdminHeader({ title, subtitle, back, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="mb-2 inline-flex items-center gap-1 rounded-md text-xs font-semibold text-slate-500 transition hover:text-sea-700">
            <ChevronLeft size={15} aria-hidden /> {back.label}
          </Link>
        )}
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ title, actions, children, className = '', padded = true }) {
  return (
    <section className={`overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
          {title && <h2 className="font-sans text-sm font-semibold text-slate-800">{title}</h2>}
          {actions}
        </div>
      )}
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  )
}

const TONES = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  sea: 'bg-sea-50 text-sea-800 ring-sea-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-rose-50 text-rose-800 ring-rose-200',
  brand: 'bg-brand-50 text-brand-800 ring-brand-200',
}
const DOTS = { slate: 'bg-slate-400', sea: 'bg-sea-500', amber: 'bg-amber-500', red: 'bg-rose-500', brand: 'bg-brand-500' }
export function Badge({ tone = 'slate', children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[tone]}`} aria-hidden />
      {children}
    </span>
  )
}


const SOLID = {
  amber: 'from-amber-400 to-orange-500 shadow-orange-500/30',
  sea: 'from-sea-400 to-sea-600 shadow-sea-600/30',
  red: 'from-rose-400 to-rose-600 shadow-rose-600/30',
  brand: 'from-brand-500 to-brand-700 shadow-brand-700/30',
  slate: 'from-slate-400 to-slate-600 shadow-slate-600/30',
}
const GLOW = { amber: 'bg-amber-400/15', sea: 'bg-sea-400/15', red: 'bg-rose-400/15', brand: 'bg-brand-400/15', slate: 'bg-slate-400/15' }
const BAR = { amber: 'from-amber-400 to-orange-500', sea: 'from-sea-400 to-sea-600', red: 'from-rose-400 to-rose-600', brand: 'from-brand-500 to-brand-700', slate: 'from-slate-300 to-slate-500' }

export function Stat({ label, value, hint, icon: Icon, tone = 'brand', to }) {
  const body = (
    <div className={`relative flex h-full items-start gap-4 overflow-hidden rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition ${to ? 'hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-200/70' : ''}`}>
      <span className={`pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full ${GLOW[tone]}`} aria-hidden />
      <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${BAR[tone]}`} aria-hidden />
      {Icon && (
        <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-lg ${SOLID[tone]}`}>
          <Icon size={20} aria-hidden />
        </span>
      )}
      <div className="relative min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-slate-900">{value}</p>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  )
  return to ? <Link to={to} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-sea-500">{body}</Link> : body
}

/** Small coloured icon for a panel heading. */
export function PanelIcon({ icon: Icon, tone = 'sea' }) {
  return (
    <span className={`mr-2 inline-grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br align-middle text-white shadow-sm ${SOLID[tone]}`}>
      <Icon size={15} aria-hidden />
    </span>
  )
}

/** Accessible modal: focus moves in, Escape closes, focus returns to the opener. */
export function Modal({ title, onClose, children, footer, size = 'md' }) {
  const titleId = useId()
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const opener = document.activeElement
    const first = ref.current?.querySelector('input:not([type=hidden]), select, textarea, button:not([data-close])')
    ;(first ?? ref.current)?.focus()
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [])
  const width = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' }[size]
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-brand-950/50 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`relative max-h-[92vh] w-full ${width} overflow-y-auto rounded-t-2xl bg-white shadow-xl outline-none sm:rounded-2xl`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 id={titleId} className="font-sans text-base font-semibold text-slate-900">
            {title}
          </h2>
          <button type="button" data-close onClick={onClose} className="rounded p-1 text-slate-400 hover:text-brand-700" aria-label="Close">
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  )
}

export function Btn({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }) {
  const v = {
    primary: 'bg-brand-700 text-white shadow-sm hover:bg-brand-800',
    accent: 'bg-accent-600 text-white shadow-sm hover:bg-accent-700',
    sea: 'bg-sea-600 text-white shadow-sm hover:bg-sea-700',
    outline: 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50',
    danger: 'border border-rose-200 bg-white text-rose-700 shadow-sm hover:bg-rose-50',
    ghost: 'text-brand-700 hover:bg-slate-100',
  }[variant]
  const s = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm' }[size]
  return <button type={type} className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${v} ${s} ${className}`} {...props} />
}

export function BtnLink({ to, variant = 'primary', className = '', children }) {
  const v = { primary: 'bg-brand-700 text-white shadow-sm hover:bg-brand-800', outline: 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50' }[variant]
  return (
    <Link to={to} className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${v} ${className}`}>
      {children}
    </Link>
  )
}

/** The row's main action: an element marked data-row-action, else the row's first link. */
const rowTarget = (tr) => tr.querySelector('[data-row-action]') ?? tr.querySelector('a[href]')

/** Clicking anywhere on a row opens it, not just the (sometimes tiny) name link. */
function openRow(e) {
  if (e.button !== 0 || e.target.closest('a, button, input, select, textarea, label, summary, [role="button"], [role="menu"]')) return
  if (window.getSelection?.()?.toString()) return // the user is selecting text
  const tr = e.target.closest('tbody > tr')
  const target = tr && rowTarget(tr)
  if (!target) return
  if ((e.ctrlKey || e.metaKey) && target.href) return window.open(target.href, '_blank', 'noopener')
  target.click()
}

/** Table wrapper that scrolls sideways on small screens. */
export function Table({ head, children, empty, caption }) {
  const ref = useRef(null)
  const labels = head.map((h) => (typeof h === 'string' ? h : typeof h?.label === 'string' ? h.label : ''))
  // On phones each row becomes a card; every cell shows its column name (see .rtable in index.css).
  useLayoutEffect(() => {
    ref.current?.querySelectorAll('tbody > tr').forEach((tr) => {
      ;[...tr.children].forEach((td, i) => td.setAttribute('data-label', labels[i] ?? ''))
      tr.classList.toggle('cursor-pointer', Boolean(rowTarget(tr)))
    })
  })
  return (
    <div className="overflow-x-auto">
      <table ref={ref} onClick={openRow} className="rtable w-full text-left text-sm sm:min-w-[640px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="border-y border-slate-200/80 bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className={`px-4 py-2.5 font-semibold ${h?.className ?? ''}`}>
                {h?.label ?? h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&>tr]:transition-colors [&>tr:hover]:bg-slate-50/80">{children}</tbody>
      </table>
      {empty}
    </div>
  )
}
