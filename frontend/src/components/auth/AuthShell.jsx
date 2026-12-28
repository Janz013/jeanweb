import { Link } from 'react-router-dom'
import Scenery from '../ui/Scenery'

/** Two-panel layout for staff login and password reset: brand art on the left, form on the right (desktop). */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-[calc(100vh-5rem)] lg:grid-cols-2">
      <div className="flex items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md">
          <h1 className="text-3xl font-extrabold">{title}</h1>
          {subtitle && <p className="mt-2 text-slate-600">{subtitle}</p>}
          <div className="mt-8 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-slate-600">{footer}</div>}
        </div>
      </div>
      <div className="relative hidden overflow-hidden rounded-r-[4rem] bg-brand-900 lg:order-first lg:block">
        <Scenery className="absolute inset-0 h-full w-full" variant={1} />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-950/80 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <p className="font-display text-3xl font-bold text-white">Staff area</p>
          <p className="mt-3 max-w-md text-brand-100">
            Manage reservations, schedules and payments. Looking for your booking?{' '}
            <Link to="/bookings/track" className="font-semibold text-sea-300 underline">
              Track your reservation
            </Link>{' '}
            instead. Travelers don't need an account.
          </p>
        </div>
      </div>
    </div>
  )
}
