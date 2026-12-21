/**
 * Joiners or private. Joiners share the tour with other travelers; private is the group's own
 * vehicle or boat. Each tour says which it offers; private has its own price.
 * Van transfers work the same way: a shared van (per person) or a private van (one price for the
 * whole van). The server always recomputes the price: these are for display.
 */
export const TOUR_TYPES = {
  JOINERS: { label: 'Joiners', long: 'Joiners (shared tour)', hint: 'Join other travelers on the same tour' },
  PRIVATE: { label: 'Private', long: 'Private tour', hint: 'Just your group, with your own vehicle or boat' },
}
export const VAN_TYPES = {
  JOINERS: { label: 'Shared van', long: 'Shared van', hint: 'A seat in a van with other passengers' },
  PRIVATE: { label: 'Private van', long: 'Private van (the whole van)', hint: 'The whole van just for your group' },
}

/** A van transfer, not a tour package. */
export const isVan = (tour) => tour?.kind === 'VAN'

/** Where a tour's (or van transfer's) page is. */
export const packagePath = (t) => `/${isVan(t) ? 'vans' : 'tours'}/${t.slug}`

const typesOf = (van) => (van ? VAN_TYPES : TOUR_TYPES)

/** The types a tour offers, joiners first. */
export const offeredTypes = (tour) => [tour?.offersJoiners !== false && 'JOINERS', tour?.offersPrivate && tour?.privatePrice != null && 'PRIVATE'].filter(Boolean)

/** The type to use: the one asked for if the tour offers it, otherwise the tour's first. */
export function resolveType(tour, wanted) {
  const offered = offeredTypes(tour)
  return offered.includes(wanted) ? wanted : offered[0] ?? 'JOINERS'
}

/** Price of one unit: per person, or for a private van the whole van. Joiners pay the date's price (or the tour's). */
export const priceFor = (tour, schedule, type) => (type === 'PRIVATE' ? tour.privatePrice : schedule?.price ?? tour.price)

/** A private van is one price for the whole van. */
export const isPerVehicle = (tour, type) => isVan(tour) && type === 'PRIVATE'

/** What one price is for: "person" or "van". */
export const priceUnit = (tour, type) => (isPerVehicle(tour, type) ? 'van' : 'person')

/** The total for this many travelers: per person, or the van's price whatever the group size. */
export const totalFor = (tour, schedule, type, n) => (isPerVehicle(tour, type) ? Number(priceFor(tour, schedule, type)) : Number(priceFor(tour, schedule, type)) * n)

/** "Joiners", "Private tour", "Shared van", "Private van (the whole van)"… */
export const tourTypeLabel = (type, { long = false, van = false } = {}) => (typesOf(van)[type] ?? typesOf(van).JOINERS)[long ? 'long' : 'label']

export const typeInfo = (type, { van = false } = {}) => typesOf(van)[type] ?? typesOf(van).JOINERS
