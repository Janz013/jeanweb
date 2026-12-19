import { createContext, useContext } from 'react'

/**
 * { user, status: 'loading' | 'authenticated' | 'anonymous', login, logout, refresh, setUser }
 * Only staff and admins log in (travelers book without an account). The session itself is an
 * httpOnly cookie; this only mirrors who is logged in.
 */
export const AuthContext = createContext(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

export const isStaff = (user) => user?.role === 'ADMIN' || user?.role === 'STAFF'
