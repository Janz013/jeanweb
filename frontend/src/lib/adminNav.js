import { BarChart3, Bus, CalendarRange, ClipboardList, Images, LayoutDashboard, Map, MessageSquare, Package, Settings, Star, Tags, UserCog, Users, Wallet } from 'lucide-react'

/** Admin sidebar. `roles` limits an item to those roles (the API checks again). */
export const ADMIN_NAV = [
  { group: null, items: [{ to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true }] },
  {
    group: 'Reservations',
    items: [
      { to: '/admin/reservations', label: 'Reservations', icon: ClipboardList },
      { to: '/admin/schedules', label: 'Schedules', icon: CalendarRange },
      { to: '/admin/payments', label: 'Payments', icon: Wallet },
      { to: '/admin/customers', label: 'Customers', icon: Users },
    ],
  },
  {
    group: 'Catalogue',
    items: [
      { to: '/admin/tours', label: 'Tour packages', icon: Package },
      { to: '/admin/vans', label: 'Van transfers', icon: Bus },
      { to: '/admin/destinations', label: 'Destinations', icon: Map },
      { to: '/admin/categories', label: 'Categories', icon: Tags },
      { to: '/admin/gallery', label: 'Gallery', icon: Images },
      { to: '/admin/reviews', label: 'Reviews', icon: Star },
    ],
  },
  {
    group: 'Office',
    items: [
      { to: '/admin/inquiries', label: 'Inquiries', icon: MessageSquare },
      { to: '/admin/reports', label: 'Reports', icon: BarChart3, roles: ['ADMIN'] },
      { to: '/admin/staff', label: 'Staff accounts', icon: UserCog, roles: ['ADMIN'] },
      { to: '/admin/settings', label: 'Website settings', icon: Settings, roles: ['ADMIN'] },
    ],
  },
]

export function navFor(role) {
  return ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || i.roles.includes(role)) })).filter((g) => g.items.length)
}
