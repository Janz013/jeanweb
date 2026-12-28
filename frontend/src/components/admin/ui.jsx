import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, SearchX, X } from 'lucide-react'
import { useAdminTitleSlot } from '../../context/adminHeader'
import { initials } from '../../lib/inquiryChat'
import Photo from '../ui/Photo'

/**
 * A page's title and main buttons. Inside the admin the title sits in the top bar (with a back
 * arrow on detail pages), and `toolbar` (e.g. tabs) shares one row with the buttons, so the
 * page's content starts higher. Without the layout the title shows in place.
 */
export function AdminHeader({ title, subtitle, back, actions, toolbar }) {
  const slot = useAdminTitleSlot()
  const heading = (
    <div className="flex min-w-0 items-center gap-2">
      {back && (
        <Link to={back.to} className="-ml-1.5 shrink-0 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-brand-700" title={back.label}>
          <ChevronLeft size={20} aria-hidden />
          <span className="sr-only">{back.label}</span>
        </Link>
      )}
      <div className="min-w-0">
        <h1 className="truncate text-lg font-bold leading-tight text-brand-800 sm:text-xl">{title}</h1>
        {subtitle && (
          <p className="hidden truncate text-xs text-slate-500 md:block" title={typeof subtitle === 'string' ? subtitle : undefined}>
            {subtitle}
          </p>
        )}
      </div>
    </div>
  )
  const bar = (toolbar || actions) && (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      {toolbar && <div className="min-w-0 max-w-full max-sm:w-full">{toolbar}</div>}
      {/* On phones the buttons share the full width, easy to reach with a thumb. */}
      {actions && <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:grow max-sm:*:whitespace-nowrap max-sm:*:px-3 sm:ml-auto">{actions}</div>}
    </div>
  )
  if (slot) return <>{createPortal(heading, slot)}{bar}</>
  return (
    <>
      <div className="mb-4">{heading}</div>
      {bar}
    </>
  )
}

export function Panel({ title, actions, children, className = '', padded = true }) {
  return (
    <section className={`admin-card overflow-hidden ${className}`}>
      {(title || actions) && (
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-brand-100 bg-brand-50 px-4 py-2.5 sm:px-5">
          {title && <h2 className="text-[15px] font-bold text-brand-800">{title}</h2>}
          {actions}
        </div>
      )}
      <div className={padded ? 'p-4 sm:p-5' : ''}>{children}</div>
    </section>
  )
}

const TONES = {
  slate: 'bg-slate-200/70 text-slate-700',
  green: 'bg-emerald-100 text-emerald-900',
  amber: 'bg-amber-100 text-amber-900',
  red: 'bg-rose-100 text-rose-900',
  brand: 'bg-brand-100 text-brand-800',
}
/** A flat label, the same shape as StatusBadge. */
export function Badge({ tone = 'slate', children }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${TONES[tone]}`}>{children}</span>
}

/** Key numbers side by side in one ruled box, like a line of a ledger. Holds `Stat`s. */
export function StatStrip({ className = '', children }) {
  return <div className={`admin-card grid gap-px overflow-hidden bg-brand-100 ${className}`}>{children}</div>
}

/** One key number in a StatStrip: label, value and a short note. Links somewhere when `to` is given. */
export function Stat({ label, value, hint, to, alert = false }) {
  const body = (
    <>
      <p className={`text-[13px] font-medium text-slate-600 sm:text-sm ${to ? 'group-hover:text-sea-700 group-hover:underline' : ''}`}>{label}</p>
      <p className={`mt-1 font-display text-lg font-bold leading-tight tabular-nums sm:text-2xl ${alert ? 'text-rose-700' : 'text-brand-800'}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </>
  )
  const cls = 'block min-w-0 bg-white px-3 py-3.5 sm:p-4 sm:px-5'
  return to ? (
    <Link to={to} className={`group ${cls} transition hover:bg-sea-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sea-500`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/** The tour's own photo beside its name, so staff recognise the tour before reading. Decorative. */
export function TourThumb({ tour, className = 'h-10 w-14' }) {
  return (
    <span className={`block shrink-0 overflow-hidden rounded bg-brand-100 ${className}`} aria-hidden>
      <Photo src={tour?.coverImageUrl} alt="" width={160} variant={tour?.id} className="h-full w-full" />
    </span>
  )
}

/** A person's initials in a plain circle. */
export function Initials({ name }) {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700" aria-hidden>
      {initials(name)}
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
      <div className="absolute inset-0 bg-brand-950/60" onClick={onClose} aria-hidden />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`relative max-h-[92vh] w-full ${width} overflow-y-auto rounded-t-xl bg-white shadow-xl outline-none sm:rounded-xl`}>
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-brand-100 bg-brand-50 px-5 py-3.5">
          <h2 id={titleId} className="text-base font-bold text-brand-800">
            {title}
          </h2>
          <button type="button" data-close onClick={onClose} className="-m-2 rounded p-3 text-slate-500 hover:text-brand-700" aria-label="Close">
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5 max-sm:*:flex-1">{footer}</div>}
      </div>
    </div>
  )
}

export function Btn({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }) {
  // One meaning per colour: plum = the main action, red = destructive, outline/ghost = secondary.
  const v = {
    primary: 'bg-brand-700 text-white hover:bg-brand-800',
    outline: 'border border-slate-300 bg-white text-brand-700 hover:border-brand-400 hover:bg-brand-50',
    danger: 'border border-rose-300 bg-white text-rose-700 hover:bg-rose-50',
    dangerSolid: 'bg-rose-600 text-white hover:bg-rose-700',
    ghost: 'text-brand-700 hover:bg-slate-100',
  }[variant]
  const s = { sm: 'px-3 py-1.5 text-xs max-sm:min-h-9 max-sm:min-w-9', md: 'px-4 py-2 text-sm' }[size]
  return <button type={type} className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${v} ${s} ${className}`} {...props} />
}

export function BtnLink({ to, variant = 'primary', className = '', children }) {
  const v = { primary: 'bg-brand-700 text-white hover:bg-brand-800', outline: 'border border-slate-300 bg-white text-brand-700 hover:border-brand-400 hover:bg-brand-50' }[variant]
  return (
    <Link to={to} className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${v} ${className}`}>
      {children}
    </Link>
  )
}

/**
 * "Nothing found" under a filtered list, with a way out: when a search or filter is on, a button
 * clears them (everything in the address except the tab). `keep`: other address values to keep.
 */
export function NoResults({ children, keep = ['tab'] }) {
  const [sp, setSp] = useSearchParams()
  const filtered = [...sp.entries()].some(([k, v]) => v && !keep.includes(k) && k !== 'page')
  const clear = () => setSp((prev) => new URLSearchParams([...prev.entries()].filter(([k]) => keep.includes(k))))
  return (
    <div className="flex flex-col items-center gap-3 p-8 text-center">
      <SearchX size={28} className="text-slate-300" aria-hidden />
      <p className="max-w-md text-sm text-slate-500">{children}</p>
      {filtered && (
        <Btn variant="outline" size="sm" onClick={clear}>
          <X size={14} aria-hidden /> Clear search and filters
        </Btn>
      )}
    </div>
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

/** Admin table. On phones every row is a compact card; the `rt-…` classes on a cell place it there (index.css). */
export function Table({ head, children, empty, caption }) {
  const ref = useRef(null)
  const labels = head.map((h) => (typeof h === 'string' ? h : typeof h?.label === 'string' ? h.label : ''))
  // Each cell carries its column name, which the phone cards show above the value.
  useLayoutEffect(() => {
    ref.current?.querySelectorAll('tbody > tr').forEach((tr) => {
      ;[...tr.children].forEach((td, i) => td.setAttribute('data-label', labels[i] ?? ''))
      tr.classList.toggle('cursor-pointer', Boolean(rowTarget(tr)))
    })
  })
  return (
    // On computers the rows scroll inside the box (headings stay put) instead of the whole page.
    <div className="overflow-x-auto sm:max-h-[max(22rem,calc(100dvh-15rem))] sm:overflow-y-auto">
      <table ref={ref} onClick={openRow} className="rtable w-full text-left text-sm sm:min-w-[640px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="sticky top-0 z-10 bg-white text-xs text-brand-700 shadow-[inset_0_-2px_0_var(--color-brand-200)]">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className={`px-4 py-3 font-semibold ${h?.className ?? ''}`}>
                {h?.label ?? h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&>tr]:transition-colors [&>tr:hover]:bg-sea-50">{children}</tbody>
      </table>
      {empty}
    </div>
  )
}
