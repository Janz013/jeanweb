import { createContext, useContext } from 'react'

/** Short "Saved" / "Reservation confirmed" messages in the admin area. */
export const ToastContext = createContext({ notify: () => {} })

export function useToast() {
  return useContext(ToastContext)
}
