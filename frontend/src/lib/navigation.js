import { LayoutDashboard, UserCog } from 'lucide-react'

export const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/tours', label: 'Tour Packages' },
  { to: '/vans', label: 'Van Transfers' },
  { to: '/destinations', label: 'Destinations' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/reviews', label: 'Reviews' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
]

/** Links in the staff account menu (shown on the public site while a staff member is logged in). */
export function userLinks() {
  return [
    { to: '/admin', label: 'Admin dashboard', icon: LayoutDashboard },
    { to: '/admin/profile', label: 'Profile & security', icon: UserCog },
  ]
}

/**
 * Pages that open with a dark photo banner. On these the top bar starts see-through over the photo (white
 * text, white logo) and turns solid white once the visitor scrolls; elsewhere it is always solid white.
 */
const PHOTO_TOP = new Set(['/', '/tours', '/vans', '/destinations', '/gallery', '/reviews', '/about', '/contact', '/privacy', '/terms'])
export function hasPhotoTop(pathname) {
  return PHOTO_TOP.has(pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname)
}
