/** Tour list filters: the URL query string is the source of truth. */
export const SORTS = [
  { value: 'featured', label: 'Recommended' },
  { value: 'popular', label: 'Most booked' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'duration_asc', label: 'Shortest first' },
  { value: 'newest', label: 'Newest' },
]
export const FILTER_KEYS = ['q', 'destination', 'category', 'minPrice', 'maxPrice', 'date', 'available', 'sort']
/** Tours are shown grouped by destination, so one page holds them all (the API's maximum). */
export const PAGE_SIZE = 100

/** Build API params from the URL, dropping empty and invalid values. */
export function toApiParams(sp) {
  const p = { limit: PAGE_SIZE }
  for (const k of FILTER_KEYS) {
    const v = sp.get(k)
    if (v) p[k] = v
  }
  if (p.sort && !SORTS.some((s) => s.value === p.sort)) delete p.sort
  if (p.available !== 'true') delete p.available
  for (const k of ['minPrice', 'maxPrice']) if (p[k] && !(Number(p[k]) >= 0)) delete p[k]
  const page = Number(sp.get('page'))
  if (page > 1) p.page = Math.floor(page)
  return p
}

/**
 * Groups tours under their destination, keeping the chosen sort inside each group.
 * Destinations follow the order of the destination list; tours without one come last.
 */
export function groupByDestination(tours, destinations = []) {
  const order = new Map((destinations ?? []).map((d, i) => [d.slug, i]))
  const groups = new Map()
  for (const t of tours) {
    const key = t.destination?.slug ?? ''
    if (!groups.has(key)) groups.set(key, { destination: t.destination ?? null, tours: [] })
    groups.get(key).tours.push(t)
  }
  const rank = (g) => (g.destination ? order.get(g.destination.slug) ?? order.size : Infinity)
  return [...groups.values()].sort((a, b) => rank(a) - rank(b) || (a.destination?.name ?? '').localeCompare(b.destination?.name ?? ''))
}
