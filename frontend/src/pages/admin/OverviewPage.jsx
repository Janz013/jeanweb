import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowRight, BadgeCheck, MessageSquareWarning, BarChart3, BellRing, CalendarClock, CalendarPlus, CheckCircle2, ChevronRight, ClipboardList, MessageSquare, Package, Star, Trophy, Users, Wallet } from 'lucide-react'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useAuth } from '../../context/auth'
import { Panel, PanelIcon, Stat } from '../../components/admin/ui'
import HeroScenery from '../../components/ui/HeroScenery'
import MonthlyChart from '../../components/admin/MonthlyChart'
import StatusBadge from '../../components/booking/StatusBadge'
import { ErrorState, Loading } from '../../components/ui/States'
import { formatDate, formatLongDate, formatTime, peso } from '../../lib/format'

function Attention({ attention }) {
  const items = [
    { n: attention.paymentClaims ?? 0, label: 'customer(s) say they paid: check and record', to: '/admin/reservations?flag=payment_claim', icon: BadgeCheck },
    { n: attention.cancelRequests ?? 0, label: 'cancellation request(s) to decide', to: '/admin/reservations?flag=cancel_request', icon: MessageSquareWarning },
    { n: attention.pendingReservations, label: 'reservation(s) waiting for confirmation', to: '/admin/reservations?status=PENDING', icon: ClipboardList },
    { n: attention.newInquiries, label: 'new inquiry(ies)', to: '/admin/inquiries', icon: MessageSquare },
    { n: attention.pendingReviews, label: 'review(s) to approve', to: '/admin/reviews?status=PENDING', icon: Star },
  ].filter((i) => i.n > 0)
  if (!items.length)
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <CheckCircle2 size={18} className="text-sea-500" aria-hidden /> Nothing needs your attention right now.
      </p>
    )
  return (
    <ul className="-mx-2 space-y-1">
      {items.map(({ n, label, to, icon: Icon }) => (
        <li key={to}>
          <Link to={to} className="group flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50">
            <span className="rounded-lg bg-amber-50 p-2 text-amber-700 ring-1 ring-inset ring-amber-200">
              <Icon size={16} aria-hidden />
            </span>
            <span className="flex-1">
              <span className="font-semibold tabular-nums text-slate-900">{n}</span> {label}
            </span>
            <ChevronRight size={16} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function OverviewPage() {
  usePageTitle('Admin overview')
  const { user } = useAuth()
  const { data, loading, error, reload } = useApi('/admin/stats')
  const [series, setSeries] = useState('bookings')

  if (loading) return <Loading className="min-h-[50vh]" />
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return null
  const r = data.reservations

  return (
    <>
      <section className="relative mb-6 overflow-hidden rounded-2xl bg-brand-900 text-white shadow-lg shadow-brand-900/20">
        <HeroScenery className="absolute inset-0 h-full w-full opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-r from-brand-950/95 via-brand-900/80 to-brand-900/20" />
        <div className="relative flex flex-wrap items-end justify-between gap-6 p-6 sm:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sea-300">{formatLongDate(data.today)}</p>
            <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Good day, {user?.firstName ?? 'there'}</h1>
            <p className="mt-2 max-w-xl text-sm text-brand-100">
              {r.pending > 0 ? (
                <>
                  You have <span className="font-semibold text-white">{r.pending} reservation{r.pending === 1 ? '' : 's'}</span> waiting for confirmation
                </>
              ) : (
                'All reservations are reviewed'
              )}
              {' · '}
              <span className="font-semibold text-white">{data.upcomingDepartures.length}</span> departure{data.upcomingDepartures.length === 1 ? '' : 's'} in the next 7 days.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/reservations?status=PENDING" className="inline-flex items-center gap-1.5 rounded-lg bg-accent-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-accent-900/30 transition hover:bg-accent-600">
              Review reservations <ArrowRight size={16} aria-hidden />
            </Link>
            <Link to="/admin/schedules" className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20">
              <CalendarPlus size={16} aria-hidden /> Departures
            </Link>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Pending reservations" value={r.pending} hint={`${r.confirmed} confirmed · ${r.total} in total`} icon={ClipboardList} tone="amber" to="/admin/reservations?status=PENDING" />
        <Stat label="Payments this month" value={peso(data.revenue.thisMonth)} hint={`${peso(data.revenue.total)} recorded in total`} icon={Wallet} tone="sea" />
        <Stat label="Outstanding balances" value={peso(data.revenue.outstanding)} hint="Active reservations not fully paid" icon={AlertCircle} tone="red" to="/admin/reservations?paymentStatus=UNPAID" />
        <Stat label="Customers" value={data.customers} hint={`${data.tourPackages.active} active tour(s) · ${data.destinations.active} destination(s)`} icon={Users} tone="brand" to="/admin/customers" />
      </div>
      <p className="mt-2 text-xs text-slate-500">{data.revenue.note}</p>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Panel title={<><PanelIcon icon={BellRing} tone="amber" />Needs attention</>}>
          <Attention attention={data.attention} />
        </Panel>
        <Panel
          className="xl:col-span-2"
          title={<><PanelIcon icon={BarChart3} tone="sea" />{series === 'bookings' ? 'Reservations per month' : 'Payments received per month (net of refunds)'}</>}
          actions={
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium" role="group" aria-label="Chart">
              {[
                ['bookings', 'Reservations'],
                ['revenue', 'Payments'],
              ].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={series === k} onClick={() => setSeries(k)} className={`rounded-md px-3 py-1 ${series === k ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'}`}>
                  {l}
                </button>
              ))}
            </div>
          }
        >
          {series === 'bookings' ? (
            <MonthlyChart data={data.monthly} valueKey="bookings" label="Reservations" integer />
          ) : (
            <MonthlyChart data={data.monthly} valueKey="revenue" label="Payments" format={(v) => peso(Math.round(v))} />
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title={<><PanelIcon icon={ClipboardList} tone="brand" />Latest reservations</>} actions={<Link to="/admin/reservations" className="text-sm font-semibold text-sea-700 hover:underline">View all</Link>} padded={false}>
          {data.recentBookings.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No reservations yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentBookings.map((b) => (
                <li key={b.id}>
                  <Link to={`/admin/reservations/${b.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-slate-50">
                    <span className="w-full font-mono text-xs font-semibold text-brand-700 sm:w-40">{b.referenceNo}</span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium text-slate-800">{b.contactName}</span>
                      <span className="text-slate-500">
                        {' '}
                        · {b.tourPackage?.title} · {formatDate(b.travelDate)} · {b.numTravelers} pax
                      </span>
                    </span>
                    <StatusBadge status={b.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={<><PanelIcon icon={CalendarClock} tone="sea" />Departures in the next 7 days</>} padded={false} actions={<Link to="/admin/schedules" className="text-sm font-semibold text-sea-700 hover:underline">Schedules</Link>}>
          {data.upcomingDepartures.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No departures in the next 7 days.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.upcomingDepartures.map((s) => (
                <li key={s.id}>
                  <Link to={`/admin/reservations?scheduleId=${s.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sea-50 text-center leading-none text-sea-700 ring-1 ring-inset ring-sea-200">
                      <span>
                        <span className="block text-[10px] font-semibold uppercase">{formatDate(s.departureDate, { month: 'short' })}</span>
                        <span className="block text-sm font-bold">{formatDate(s.departureDate, { day: 'numeric' })}</span>
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block font-medium text-slate-800">
                        {formatDate(s.departureDate, { weekday: 'short', month: 'short', day: 'numeric' })}
                        {s.departureTime && ` · ${formatTime(s.departureTime)}`}
                      </span>
                      <span className="block truncate text-xs text-slate-500">{s.tourPackage?.title}</span>
                    </span>
                    <span className="text-right text-xs tabular-nums text-slate-600">
                      <span className="block font-semibold text-brand-700">{s.reservedSlots} booked</span>
                      {s.overCapacityBy > 0 ? <span className="font-semibold text-accent-700">{s.overCapacityBy} over</span> : `${s.availableSlots} left`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {data.popularPackages.length > 0 && (
        <Panel className="mt-6" title={<><PanelIcon icon={Trophy} tone="amber" />Most booked tours</>} padded={false}>
          <ul className="divide-y divide-slate-100">
            {data.popularPackages.map((p) => (
              <li key={p.tourPackage.id} className="flex flex-wrap items-center gap-4 px-5 py-3 text-sm">
                <Package size={18} className="text-amber-500" aria-hidden />
                <span className="flex-1 font-medium text-slate-800">{p.tourPackage.title}</span>
                <span className="tabular-nums text-slate-600">{p.bookings} reservation(s)</span>
                <span className="tabular-nums text-slate-600">{p.travelers} traveler(s)</span>
                <span className="w-28 text-right font-semibold tabular-nums text-brand-700">{peso(p.bookingValue)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  )
}
