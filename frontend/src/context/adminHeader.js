import { createContext, useContext } from 'react'

/**
 * The spot in the admin top bar where the current page's title goes (a DOM element, or null).
 * AdminLayout provides it; outside the layout (tests, previews) pages show their title in place.
 */
export const AdminTitleSlot = createContext(null)

export function useAdminTitleSlot() {
  return useContext(AdminTitleSlot)
}
