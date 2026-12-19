import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, LogOut } from 'lucide-react'
import { useAuth } from '../../context/auth'
import { userLinks } from '../../lib/navigation'

function initials(user) {
  return `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || '?'
}

export function Avatar({ user, className = '' }) {
  return (
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sea-400 text-xs font-bold text-brand-900 ${className}`} aria-hidden>
      {initials(user)}
    </span>
  )
}

/** Desktop account dropdown. `clear`: drawn on the see-through top bar over a photo, so in white. */
export default function UserMenu({ clear = false }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const onLogout = async () => {
    setOpen(false)
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-semibold transition ${
          clear ? 'text-white ring-1 ring-white/40 hover:bg-white/10' : 'text-brand-700 ring-1 ring-slate-200 hover:bg-brand-50'
        }`}
      >
        <Avatar user={user} />
        <span className="max-w-32 truncate">{user.firstName}</span>
        <ChevronDown size={16} aria-hidden className={`transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" aria-label="Account" className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl bg-white py-2 shadow-xl ring-1 ring-slate-200">
          <div className="border-b border-slate-100 px-4 pb-2">
            <p className="truncate font-semibold text-brand-700">{user.fullName}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          {userLinks().map((l) => (
            <Link key={l.to} to={l.to} role="menuitem" className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-700">
              <l.icon size={16} aria-hidden /> {l.label}
            </Link>
          ))}
          <button type="button" role="menuitem" onClick={onLogout} className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2 text-left text-sm text-rose-700 hover:bg-rose-50">
            <LogOut size={16} aria-hidden /> Log out
          </button>
        </div>
      )}
    </div>
  )
}
