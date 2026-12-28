import { useId, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'

/**
 * The filter row above an admin list. The search box is always shown. On a computer the main
 * filters (`children`) sit beside it and the rest (`more`) open from a "More filters" button; on a
 * phone everything but the search opens from one "Filters" button, so the list starts right away.
 * `activeCount` / `moreActive`: how many filters (all / only the extra ones) are switched on.
 */
export default function FilterBar({ search, children, more, activeCount = 0, moreActive = 0, onClear, extra }) {
  const panelId = useId()
  const [open, setOpen] = useState(moreActive > 0)
  const shownCount = open ? 0 : activeCount
  return (
    <div className="border-b border-slate-100 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className={`flex min-w-0 items-center gap-2 ${search ? 'flex-1 basis-56' : 'sm:hidden'}`}>
          {search}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls={more ? panelId : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm font-semibold transition sm:hidden ${open || activeCount ? 'border-sea-300 bg-sea-50 text-sea-800' : 'border-slate-300 bg-white text-slate-700'}`}
          >
            <SlidersHorizontal size={15} aria-hidden /> Filters
            {shownCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-sea-600 px-1 text-[11px] text-white">{shownCount}</span>}
          </button>
        </div>
        <div className={`${open ? 'grid' : 'hidden'} w-full grid-cols-2 items-end gap-3 sm:flex sm:w-auto sm:flex-wrap sm:items-center`}>{children}</div>
        {more && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls={panelId}
            className={`hidden items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition sm:inline-flex ${open || moreActive ? 'border-sea-300 bg-sea-50 text-sea-800' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-300'}`}
          >
            <SlidersHorizontal size={15} aria-hidden /> {open ? 'Fewer filters' : 'More filters'}
            {!open && moreActive > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-sea-600 px-1 text-[11px] text-white">{moreActive}</span>}
          </button>
        )}
        {activeCount > 0 && onClear && (
          <button type="button" onClick={onClear} className={`${open ? 'inline-flex' : 'hidden sm:inline-flex'} items-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-slate-500 hover:text-rose-700`}>
            <X size={15} aria-hidden /> Clear
          </button>
        )}
        {extra}
      </div>
      {more && (
        <div id={panelId} className={`${open ? 'grid sm:flex' : 'hidden'} mt-3 grid-cols-2 items-end gap-3 max-sm:border-t max-sm:border-slate-100 max-sm:pt-3 sm:flex-wrap sm:items-center sm:rounded-lg sm:bg-slate-50 sm:p-3`}>
          {more}
        </div>
      )}
    </div>
  )
}
