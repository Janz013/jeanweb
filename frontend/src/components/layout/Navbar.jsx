import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ListChecks, LogOut, Menu, X } from 'lucide-react'
import Container from '../ui/Container'
import { NAV_LINKS, userLinks } from '../../lib/navigation'
import { useAuth } from '../../context/auth'
import UserMenu, { Avatar } from './UserMenu'
import useTripCart from '../../hooks/useTripCart'
import { useSettings } from '../../context/settings'
import { brandLogo, brandMark, brandName, brandShort } from '../../lib/brand'

const linkCls = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-semibold transition ${isActive ? 'text-accent-600' : 'text-brand-700 hover:text-sea-600'}`
/** The same links in white, for the see-through bar over a photo. */
const clearLinkCls = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-semibold transition ${isActive ? 'text-accent-300' : 'text-white/90 hover:text-sea-200'}`

/** True once the page has scrolled away from the very top. */
function useScrolled() {
  const [scrolled, setScrolled] = useState(() => typeof window !== 'undefined' && window.scrollY > 8)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return scrolled
}

export default function Navbar({ photoTop = false }) {
  const [open, setOpen] = useState(false)
  const scrolled = useScrolled()
  const { pathname } = useLocation()
  const { user, logout } = useAuth()
  const { settings } = useSettings()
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

  // See-through over the photo at the top of the page; solid white once scrolled or with the menu open.
  const clear = photoTop && !scrolled && !open
  const deskLink = clear ? clearLinkCls : linkCls
  const plain = clear ? 'text-white/90 hover:text-sea-200' : 'text-brand-700 hover:text-sea-600'

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow] duration-300 ${
        clear ? 'border-transparent bg-gradient-to-b from-brand-950/55 to-transparent bg-origin-border' : 'border-slate-200/70 bg-white/95 shadow-sm backdrop-blur'
      }`}
    >
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Container className="flex h-16 items-center justify-between gap-4 lg:h-20">
        <Link to="/" className="flex min-w-0 shrink-0 items-center gap-2.5" aria-label={`${brandName(settings)} home`}>
          {brandLogo(settings) ? (
            <img src={brandLogo(settings)} alt={brandName(settings)} className="h-10 w-auto max-w-[14rem] object-contain lg:h-14" />
          ) : (
            <>
              <img src={brandMark(settings)} alt="" className="h-9 w-9 rounded-lg lg:h-10 lg:w-10" />
              <span className={`truncate font-display text-base font-bold transition-colors lg:text-lg ${clear ? 'text-white' : 'text-brand-800'}`}>{brandShort(settings)}</span>
            </>
          )}
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV_LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={deskLink}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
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
          {user && <UserMenu clear={clear} />}
          <Link to="/tours" className="rounded-lg bg-accent-600 px-4 py-2 text-sm font-semibold text-white hover:bg-accent-700">
            Book a tour
          </Link>
        </div>

        <button
          type="button"
          className={`rounded-lg p-2 lg:hidden ${clear ? 'text-white hover:bg-white/10' : 'text-brand-700 hover:bg-brand-50'}`}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
      </Container>

      {open && (
        <nav id="mobile-menu" className="border-t border-slate-200 bg-white lg:hidden" aria-label="Mobile">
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
              <Link to="/tours" className="rounded-lg bg-accent-600 px-4 py-2.5 text-center text-sm font-semibold text-white">
                Book a tour
              </Link>
            </div>
          </Container>
        </nav>
      )}
    </header>
  )
}
