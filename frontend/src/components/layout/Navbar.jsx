import { AGENCY_NAME } from '../../lib/brand'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ListChecks, LogOut, Menu, X } from 'lucide-react'
import Container from '../ui/Container'
import Button from '../ui/Button'
import { NAV_LINKS, userLinks } from '../../lib/navigation'
import { useAuth } from '../../context/auth'
import UserMenu, { Avatar } from './UserMenu'
import useTripCart from '../../hooks/useTripCart'

const linkCls = ({ isActive }) =>
  `whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition ${isActive ? 'bg-accent-100 text-accent-700' : 'text-brand-700 hover:bg-brand-50 hover:text-sea-600'}`
const plain = 'text-brand-700 hover:text-sea-600'

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const tripCount = useTripCart().length
  const onLogout = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  // Close the mobile menu after navigating.
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className="sticky top-0 z-40 bg-white/95 shadow-sm shadow-brand-900/5 backdrop-blur">
      <div className="h-1 bg-gradient-to-r from-accent-300 via-accent-600 to-brand-700" aria-hidden />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Container className="flex h-16 items-center justify-between gap-4 lg:h-20">
        <Link to="/" className="flex shrink-0 items-center" aria-label={`${AGENCY_NAME} home`}>
          <img src="/brand/logo-wide-clear.webp" alt={AGENCY_NAME} className="h-10 w-auto lg:h-14" />
        </Link>

        <nav className="hidden items-center gap-1 xl:flex" aria-label="Main">
          {NAV_LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 xl:flex">
          {tripCount > 0 && (
            <Link to="/trip" className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold ${plain}`} aria-label={`My trip, ${tripCount} tour${tripCount === 1 ? '' : 's'}`}>
              <ListChecks size={18} aria-hidden /> My trip
              <span className="rounded-full bg-sea-500 px-1.5 text-xs font-bold text-white">{tripCount}</span>
            </Link>
          )}
          <Link to="/bookings/track" className={`px-3 py-2 text-sm font-semibold ${plain}`}>
            Track booking
          </Link>
          {/* Travelers never log in; this menu only appears for staff browsing the site. */}
          {user && <UserMenu />}
          <Button to="/tours">Book a tour</Button>
        </div>

        <button
          type="button"
          className="rounded-full p-2 text-brand-700 hover:bg-brand-50 xl:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
      </Container>

      {open && (
        <nav id="mobile-menu" className="border-t border-slate-200 bg-white xl:hidden" aria-label="Mobile">
          <Container className="flex flex-col gap-1 py-4">
            {NAV_LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>
                {l.label}
              </NavLink>
            ))}
            {tripCount > 0 && (
              <NavLink to="/trip" className={linkCls}>
                My trip ({tripCount})
              </NavLink>
            )}
            <NavLink to="/bookings/track" className={linkCls}>
              Track booking
            </NavLink>
            {user && (
              <div className="mt-3 border-t border-slate-200 pt-3">
                <p className="mb-2 flex items-center gap-2 px-3 text-sm font-semibold text-brand-700">
                  <Avatar user={user} /> {user.fullName}
                </p>
                {userLinks().map((l) => (
                  <NavLink key={l.to} to={l.to} end className={linkCls}>
                    <span className="flex items-center gap-2">
                      <l.icon size={16} aria-hidden /> {l.label}
                    </span>
                  </NavLink>
                ))}
                <button type="button" onClick={onLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-rose-700">
                  <LogOut size={16} aria-hidden /> Log out
                </button>
              </div>
            )}
            <div className="mt-3 grid gap-2">
              <Button to="/tours">Book a tour</Button>
            </div>
          </Container>
        </nav>
      )}
    </header>
  )
}
