import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight, MapPin, Search, SlidersHorizontal, X } from 'lucide-react'
import Container from '../../components/ui/Container'
import PageHeader from '../../components/ui/PageHeader'
import Pagination from '../../components/ui/Pagination'
import { CardSkeletons, EmptyState, ErrorState } from '../../components/ui/States'
import TourCard from '../../components/catalogue/TourCard'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { addDaysYmd, todayYmd } from '../../lib/dates'
import { FILTER_KEYS, SORTS, groupByDestination, toApiParams } from '../../lib/tourFilters'
import Select from '../../components/ui/Select'
import DateInput from '../../components/ui/DateInput'

const inputCls = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-sea-400 focus:ring-2 focus:ring-sea-100'

/** Words for the page: tour packages, or van transfers (same records, listed apart). */
const WORDS = {
  TOUR: { one: 'tour', many: 'tours', other: 'Other tours', search: 'Search tours, e.g. Underground River', searchLabel: 'Search tours', upcoming: 'Only tours with upcoming dates', dest: 'Destination', allDest: 'All destinations', empty: 'No tours match your search' },
  VAN: { one: 'van transfer', many: 'van transfers', other: 'Other van transfers', search: 'Search van transfers, e.g. El Nido', searchLabel: 'Search van transfers', upcoming: 'Only trips with upcoming dates', dest: 'Going to', allDest: 'Anywhere', empty: 'No van transfers match your search' },
}

function DestinationGroup({ group, startIndex, words, van }) {
  const { destination, tours } = group
  const id = `dest-${destination?.slug ?? 'other'}`
  return (
    <section aria-labelledby={id}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-slate-200 pb-2">
        <h2 id={id} className="flex items-center gap-2 font-display text-xl font-semibold text-brand-800">
          <MapPin size={18} className="text-sea-600" aria-hidden />
          {destination ? (van ? `To ${destination.name}` : destination.name) : words.other}
          <span className="text-sm font-normal text-slate-500">
            ({tours.length} {tours.length === 1 ? words.one : words.many})
          </span>
        </h2>
        {destination && (
          <Link to={`/destinations/${destination.slug}`} className="inline-flex items-center text-sm font-semibold text-brand-700 hover:underline">
            About {destination.name} <ChevronRight size={16} aria-hidden />
          </Link>
        )}
      </div>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {tours.map((t, i) => (
          <TourCard key={t.id} tour={t} index={startIndex + i} />
        ))}
      </div>
    </section>
  )
}

function Filters({ sp, update, destinations, categories, onClose, words, van }) {
  const minDate = addDaysYmd(todayYmd(), 1)
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between lg:hidden">
        <p className="font-display font-semibold text-brand-700">Filters</p>
        <button type="button" onClick={onClose} aria-label="Close filters" className="p-1 text-slate-500">
          <X size={20} aria-hidden />
        </button>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">{words.dest}</span>
        <Select className={inputCls} value={sp.get('destination') ?? ''} onChange={(e) => update({ destination: e.target.value })}>
          <option value="">{words.allDest}</option>
          {destinations?.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.name}
            </option>
          ))}
        </Select>
      </label>
      {!van && (
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Tour type</span>
        <Select className={inputCls} value={sp.get('category') ?? ''} onChange={(e) => update({ category: e.target.value })}>
          <option value="">All types</option>
          {categories?.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
      </label>
      )}
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Travel date</span>
        <DateInput min={minDate} className={inputCls} value={sp.get('date') ?? ''} onChange={(e) => update({ date: e.target.value })} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Maximum price per person (₱)</span>
        <input type="number" min="0" step="100" inputMode="numeric" placeholder="Any price" className={inputCls} defaultValue={sp.get('maxPrice') ?? ''} key={`max-${sp.get('maxPrice')}`} onBlur={(e) => update({ maxPrice: e.target.value })} />
      </label>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="h-4 w-4 rounded accent-sea-600" checked={sp.get('available') === 'true'} onChange={(e) => update({ available: e.target.checked ? 'true' : '' })} />
        {words.upcoming}
      </label>
    </div>
  )
}

/** Tour packages, or (kind="VAN") van transfers. */
export default function ToursPage({ kind = 'TOUR' }) {
  const van = kind === 'VAN'
  const words = WORDS[van ? 'VAN' : 'TOUR']
  usePageTitle(van ? 'Van transfers' : 'Tour packages')
  const [sp, setSp] = useSearchParams()
  const [showFilters, setShowFilters] = useState(false)
  const [q, setQ] = useState(sp.get('q') ?? '')

  const params = useMemo(() => ({ ...toApiParams(sp), ...(van && { kind: 'VAN', category: undefined }) }), [sp, van])
  const { data: tours, meta, loading, error, reload } = useApi('/tours', params)
  const { data: destinations } = useApi('/destinations', { limit: 100 })
  const { data: categories } = useApi(van ? null : '/categories')

  /** Merge changes into the URL; any filter change resets to page 1. */
  const update = (changes, { resetPage = true } = {}) => {
    const next = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(changes)) {
      if (v === '' || v == null) next.delete(k)
      else next.set(k, String(v))
    }
    if (resetPage) next.delete('page')
    setSp(next)
  }

  // Debounce the search box into the URL.
  useEffect(() => {
    const current = sp.get('q') ?? ''
    if (q.trim() === current) return
    const t = setTimeout(() => update({ q: q.trim() }), 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const groups = useMemo(() => groupByDestination(tours ?? [], destinations), [tours, destinations])

  const activeCount = FILTER_KEYS.filter((k) => k !== 'sort' && k !== 'q' && sp.get(k)).length
  const clearAll = () => {
    setQ('')
    setSp(new URLSearchParams())
  }

  return (
    <>
      {van ? (
        <PageHeader eyebrow="Van transfers" title="Get around Palawan by van" subtitle="Shared and private vans between towns and the airport. Reserve online and pay us directly." />
      ) : (
        <PageHeader eyebrow="Tour packages" title="Find your Palawan adventure" subtitle="Day tours with guides, transfers and fees included. Reserve online and pay us directly." />
      )}

      <Container className="py-10">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">{words.searchLabel}</span>
            <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={words.search} className={`${inputCls} py-2.5 pl-10`} />
          </label>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setShowFilters(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 lg:hidden"
            >
              <SlidersHorizontal size={16} aria-hidden /> Filters{activeCount > 0 && ` (${activeCount})`}
            </button>
            <label className="flex items-center gap-2">
              <span className="sr-only sm:not-sr-only sm:whitespace-nowrap sm:text-sm sm:text-slate-600">Sort by</span>
              <Select className={`${inputCls} py-2.5`} value={params.sort ?? 'featured'} onChange={(e) => update({ sort: e.target.value === 'featured' ? '' : e.target.value })}>
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
          <aside
            className={`${showFilters ? 'fixed inset-0 z-50 overflow-y-auto bg-white p-6' : 'hidden'} lg:static lg:block lg:self-start lg:rounded-2xl lg:bg-white lg:p-5 lg:ring-1 lg:ring-slate-200`}
            aria-label="Filters"
          >
            <Filters sp={sp} update={update} destinations={destinations} categories={categories} words={words} van={van} onClose={() => setShowFilters(false)} />
            {(activeCount > 0 || q) && (
              <button type="button" onClick={clearAll} className="mt-5 text-sm font-semibold text-accent-700 hover:underline">
                Clear all filters
              </button>
            )}
            <button type="button" onClick={() => setShowFilters(false)} className="mt-6 w-full rounded-lg bg-brand-700 py-2.5 font-semibold text-white lg:hidden">
              Show results
            </button>
          </aside>

          <div>
            {!loading && !error && meta && (
              <p className="mb-4 text-sm text-slate-600" aria-live="polite">
                {meta.total} {meta.total === 1 ? words.one : words.many} found
              </p>
            )}
            {error ? (
              <ErrorState error={error} onRetry={reload} />
            ) : loading ? (
              <CardSkeletons count={3} />
            ) : tours?.length ? (
              <>
                <div className="space-y-10">
                  {groups.map((g, gi) => (
                    <DestinationGroup key={g.destination?.slug ?? 'other'} group={g} words={words} van={van} startIndex={groups.slice(0, gi).reduce((n, x) => n + x.tours.length, 0)} />
                  ))}
                </div>
                <Pagination page={meta.page} totalPages={meta.totalPages} onChange={(p) => update({ page: p > 1 ? p : '' }, { resetPage: false })} />
              </>
            ) : (
              <EmptyState title={words.empty}>
                <p>Try another date or remove some filters.</p>
                <button type="button" onClick={clearAll} className="mt-3 font-semibold text-brand-700 underline">
                  Clear all filters
                </button>
              </EmptyState>
            )}
          </div>
        </div>
      </Container>
    </>
  )
}
