/**
 * Joiners or private. Joiners share the tour with other travelers; private is the group's own
 * vehicle or boat. Each tour says which it offers; private has its own per-person price.
 * The server always recomputes the price: these are for display.
 */
export const TOUR_TYPES = {
  JOINERS: { label: 'Joiners', long: 'Joiners (shared tour)', hint: 'Join other travelers on the same tour' },
  PRIVATE: { label: 'Private', long: 'Private tour', hint: 'Just your group, with your own vehicle or boat' },
}

/** The types a tour offers, joiners first. */
export const offeredTypes = (tour) => [tour?.offersJoiners !== false && 'JOINERS', tour?.offersPrivate && tour?.privatePrice != null && 'PRIVATE'].filter(Boolean)

/** The type to use: the one asked for if the tour offers it, otherwise the tour's first. */
export function resolveType(tour, wanted) {
  const offered = offeredTypes(tour)
  return offered.includes(wanted) ? wanted : offered[0] ?? 'JOINERS'
}

/** Per-person price: private has its own; joiners pay the date's price (or the tour's). */
export const priceFor = (tour, schedule, type) => (type === 'PRIVATE' ? tour.privatePrice : schedule?.price ?? tour.price)

export const tourTypeLabel = (type, { long = false } = {}) => (TOUR_TYPES[type] ?? TOUR_TYPES.JOINERS)[long ? 'long' : 'label']
