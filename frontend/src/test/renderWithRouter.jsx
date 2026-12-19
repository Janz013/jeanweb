import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import { SettingsContext } from '../context/settings'
import { AuthContext } from '../context/auth'
import AuthProvider from '../context/AuthProvider'
import { settings as defaultSettings } from './fixtures'

/** Exposes the current URL so tests can assert on navigation. */
export function LocationProbe() {
  const loc = useLocation()
  return <div data-testid="location" hidden>{loc.pathname + loc.search}</div>
}

/** A static auth value: anonymous by default, or logged in as `user`. */
export function fakeAuth(user = null, overrides = {}) {
  return {
    user,
    status: user ? 'authenticated' : 'anonymous',
    login: vi.fn(),
    logout: vi.fn(async () => {}),
    refresh: vi.fn(),
    setUser: vi.fn(),
    ...overrides,
  }
}

/**
 * Render `routes` at `url`.
 * - auth: a fake auth value (default anonymous), or
 * - realAuth: true to use the real AuthProvider (it calls the mocked api for /auth/me).
 */
export function renderAt(url, routes, { settings = defaultSettings, auth = fakeAuth(), realAuth = false } = {}) {
  const tree = (
    <>
      <Routes>{routes}</Routes>
      <LocationProbe />
    </>
  )
  return render(
    <MemoryRouter initialEntries={[url]}>
      <SettingsContext.Provider value={{ settings, loading: false }}>
        {realAuth ? <AuthProvider>{tree}</AuthProvider> : <AuthContext.Provider value={auth}>{tree}</AuthContext.Provider>}
      </SettingsContext.Provider>
    </MemoryRouter>,
  )
}

export { Route }
