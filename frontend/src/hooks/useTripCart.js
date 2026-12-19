import { useSyncExternalStore } from 'react'
import { getTrip, subscribeTrip } from '../lib/tripCart'

/** The tours in "My trip"; re-renders when the trip changes (also from another tab). */
export default function useTripCart() {
  return useSyncExternalStore(subscribeTrip, getTrip, getTrip)
}
