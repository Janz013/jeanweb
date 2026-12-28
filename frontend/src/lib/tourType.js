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

/** The vehicles a private group chooses from (each one price for the whole vehicle); empty when the tour has none. */
export const vehiclesOf = (tour) => (Array.isArray(tour?.privateVehicles) ? tour.privateVehicles : [])

/** The chosen vehicle, if the tour has vehicles and it is one of them. */
export const vehicleFor = (tour, vehicleId) => vehiclesOf(tour).find((v) => v.id === vehicleId) ?? null

/**
 * Price of one unit: per person, or for a private van / chosen vehicle the whole vehicle.
 * Joiners pay the date's price (or the tour's). Private with vehicles: the chosen one, or the cheapest.
 */
export function priceFor(tour, schedule, type, vehicleId = null) {
  if (type !== 'PRIVATE') return schedule?.price ?? tour.price
  return vehicleFor(tour, vehicleId)?.price ?? tour.privatePrice
}

/** A private van, or a private group's chosen vehicle, is one price for the whole vehicle. */
export const isPerVehicle = (tour, type) => type === 'PRIVATE' && (isVan(tour) || vehiclesOf(tour).length > 0)

/** What one price is for: "person", "van" or "vehicle". */
export const priceUnit = (tour, type) => (!isPerVehicle(tour, type) ? 'person' : vehiclesOf(tour).length ? 'vehicle' : 'van')

/** The total for this many travelers: per person, or the vehicle's price whatever the group size. */
export const totalFor = (tour, schedule, type, n, vehicleId = null) => Number(priceFor(tour, schedule, type, vehicleId)) * (isPerVehicle(tour, type) ? 1 : n)

/** A private group still has to pick a vehicle. */
export const needsVehicle = (tour, type, vehicleId) => type === 'PRIVATE' && vehiclesOf(tour).length > 0 && !vehicleFor(tour, vehicleId)

/** "Joiners", "Private tour", "Shared van", "Private van (the whole van)"… */
export const tourTypeLabel = (type, { long = false, van = false } = {}) => (typesOf(van)[type] ?? typesOf(van).JOINERS)[long ? 'long' : 'label']

/** A reservation's type, with the vehicle a private group chose: "Private · Van (up to 12)". */
export const bookingTypeLabel = (b, { long = false } = {}) => {
  const van = b?.tourPackage?.kind === 'VAN'
  return b?.vehicleName ? `${tourTypeLabel(b.tourType, { van })} · ${b.vehicleName}` : tourTypeLabel(b?.tourType, { long, van })
}

export const typeInfo = (type, { van = false } = {}) => typesOf(van)[type] ?? typesOf(van).JOINERS
