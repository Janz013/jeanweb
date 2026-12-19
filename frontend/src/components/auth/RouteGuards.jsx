import { useState } from 'react'
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/auth'
import { Loading } from '../ui/States'
import { homeFor, loginUrl, safeNext } from '../../lib/redirect'

/** Logged-in staff only (optionally limited to roles). Others go to the login page and come back afterwards. */
export function RequireAuth({ roles, children }) {
  const { user, status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <Loading className="min-h-[60vh]" label="Checking your session…" />
  if (!user) return <Navigate to={loginUrl(location)} replace />
  // Logged in but not allowed here (e.g. staff on an admin-only page): back to their dashboard.
  if (roles && !roles.includes(user.role)) return <Navigate to={location.pathname === homeFor(user) ? '/' : homeFor(user)} replace />
  return children ?? <Outlet />
}

/**
 * Login pages: someone who was ALREADY logged in when they opened the page is sent on.
 * Logging in on the page itself does not trigger this; the page does its own redirect
 * (otherwise this guard would race the page's own redirect).
 */
export function GuestOnly({ children }) {
  const { user, status } = useAuth()
  const [sp] = useSearchParams()
  const [userOnArrival, setUserOnArrival] = useState(undefined)
  if (userOnArrival === undefined && status !== 'loading') setUserOnArrival(user ?? null)

  if (userOnArrival === undefined) return <Loading className="min-h-[60vh]" />
  if (userOnArrival) return <Navigate to={safeNext(sp.get('next'), homeFor(userOnArrival))} replace />
  return children ?? <Outlet />
}
