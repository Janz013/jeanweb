import { createContext, useContext } from 'react'

/** Public website settings (company, social, about, policies…) from GET /settings/public. */
export const SettingsContext = createContext({ settings: null, loading: true })

export function useSettings() {
  return useContext(SettingsContext)
}
