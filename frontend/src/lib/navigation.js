import { LayoutDashboard, UserCog } from 'lucide-react'

export const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/tours', label: 'Tour Packages' },
  { to: '/vans', label: 'Van Transfers' },
  { to: '/destinations', label: 'Destinations' },
  { to: '/gallery', label: 'Gallery' },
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
