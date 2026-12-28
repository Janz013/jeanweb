/**
 * "My trip": tours the traveler wants to reserve together in one checkout.
 * Kept in localStorage so it survives closing the tab. Prices and seats shown here are a
 * snapshot from when the tour was added; the API checks everything again when the trip is sent.
 */
import { priceFor, vehicleFor } from './tourType'

const KEY = 'trip-cart'
export const MAX_TRIP_TOURS = 5
const listeners = new Set()
let cache = null

function read() {
  if (cache) return cache
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    cache = Array.isArray(raw) ? raw.filter((i) => i && Number.isInteger(i.scheduleId)) : []
  } catch {
    cache = []
  }
  return cache
}

function write(items) {
  cache = items
  try {
    localStorage.setItem(KEY, JSON.stringify(items))
  } catch {
    /* storage blocked: the cart still works for this page view */
  }
  listeners.forEach((l) => l())
}

export const getTrip = () => read()

export function subscribeTrip(listener) {
  listeners.add(listener)
  const onStorage = (e) => {
    if (e.key === KEY) {
      cache = null
      listener()
    }
  }
  window.addEventListener('storage', onStorage) // other tabs
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

/** Add a departure (or update its traveler count if it is already in the trip). Returns false when the trip is full. */
export function addToTrip(item) {
  const items = read()
  if (items.some((i) => i.scheduleId === item.scheduleId)) {
    write(items.map((i) => (i.scheduleId === item.scheduleId ? { ...i, ...item } : i)))
    return true
  }
  if (items.length >= MAX_TRIP_TOURS) return false
  write([...items, item])
  return true
}

export const updateTripItem = (scheduleId, patch) => write(read().map((i) => (i.scheduleId === scheduleId ? { ...i, ...patch } : i)))
export const removeFromTrip = (scheduleId) => write(read().filter((i) => i.scheduleId !== scheduleId))
export const clearTrip = () => write([])

/** Snapshot of a tour departure for the cart. */
export function tripItemFrom(tour, schedule, numTravelers, tourType = 'JOINERS', vehicleId = null) {
  const vehicle = tourType === 'PRIVATE' ? vehicleFor(tour, vehicleId) : null
  return {
    scheduleId: schedule.id,
    slug: tour.slug,
    tourId: tour.id,
    kind: tour.kind ?? 'TOUR', // a private van is one price for the whole van
    title: tour.title,
    coverImageUrl: tour.coverImageUrl ?? null,
    departureDate: schedule.departureDate,
    departureTime: schedule.departureTime ?? null,
    tourType,
    // A private group's vehicle: one price for the whole vehicle.
    vehicleId: vehicle?.id ?? null,
    vehicleName: vehicle?.name ?? null,
    perVehicle: Boolean(vehicle) || ((tour.kind ?? 'TOUR') === 'VAN' && tourType === 'PRIVATE'),
    price: priceFor(tour, schedule, tourType, vehicle?.id),
    minTravelers: Math.max(1, tour.minTravelers ?? 1),
    maxTravelers: Math.max(1, Math.min(tour.maxTravelersPerBooking ?? 50, 50)),
    numTravelers,
  }
}
