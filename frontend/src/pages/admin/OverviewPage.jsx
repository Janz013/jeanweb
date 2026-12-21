import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, BadgeCheck, MessageSquareWarning, BarChart3, BellRing, CalendarClock, CheckCircle2, ChevronRight, ClipboardList, MapPinned, MessageSquare, Star, Trophy, Users, Wallet } from 'lucide-react'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useAuth } from '../../context/auth'
import { BtnLink, Panel, PanelIcon, Stat } from '../../components/admin/ui'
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
        <CheckCircle2 size={18} className="text-sea-600" aria-hidden /> Nothing needs your attention right now.
      </p>
    )
  return (
    <ul className="-mx-2 space-y-1">
      {items.map(({ n, label, to, icon: Icon }) => (
        <li key={to}>
          <Link to={to} className="group flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-600">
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

/** Departures listed on the overview; the rest are one click away. */
const DEPARTURES_SHOWN = 5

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
      <section className="admin-card mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h1 className="font-sans text-xl font-semibold tracking-tight text-slate-900">Good day, {user?.firstName ?? 'there'}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {formatLongDate(data.today)}
            {' · '}
            {r.pending > 0 ? (
              <>
                <span className="font-semibold text-slate-800">{r.pending}</span> reservation{r.pending === 1 ? '' : 's'} waiting for confirmation
              </>
            ) : (
              'All reservations are reviewed'
            )}
            {' · '}
            <span className="font-semibold text-slate-800">{data.upcomingDepartures.length}</span> departure{data.upcomingDepartures.length === 1 ? '' : 's'} in the next 7 days
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {r.pending > 0 && (
            <BtnLink to="/admin/reservations?status=PENDING">
              <ClipboardList size={16} aria-hidden /> Review reservations ({r.pending})
            </BtnLink>
          )}
          <BtnLink to="/admin/tours/new" variant="outline">
            <MapPinned size={16} aria-hidden /> Add a tour
          </BtnLink>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Pending reservations" value={r.pending} hint={`${r.confirmed} confirmed · ${r.total} in total`} icon={ClipboardList} tone="amber" to="/admin/reservations?status=PENDING" />
        <Stat label="Payments this month" value={peso(data.revenue.thisMonth)} hint={`${peso(data.revenue.total)} recorded in total`} icon={Wallet} tone="sea" />
        <Stat label="Outstanding balances" value={peso(data.revenue.outstanding)} hint="Active reservations not fully paid" icon={AlertCircle} tone="red" to="/admin/reservations?paymentStatus=UNPAID" />
        <Stat label="Customers" value={data.customers} hint={`${data.tourPackages.active} active tour(s) · ${data.destinations.active} destination(s)`} icon={Users} tone="brand" to="/admin/customers" />
      </div>
      <p className="mt-2 text-xs text-slate-500">{data.revenue.note}</p>

      {/* Two columns that stack on their own, so a short panel never leaves a gap beside a tall one.
          The side column comes first in the page so phones show what needs doing before the chart. */}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-start-3 xl:row-start-1">
          <Panel title={<><PanelIcon icon={BellRing} />Needs attention</>}>
            <Attention attention={data.attention} />
          </Panel>

          <Panel title={<><PanelIcon icon={CalendarClock} />Next 7 days</>} padded={false} actions={<Link to="/admin/schedules?view=calendar" className="text-sm font-semibold text-sea-700 hover:underline">Calendar</Link>}>
            {data.upcomingDepartures.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">No departures in the next 7 days.</p>
            ) : (
              <>
                <ul className="divide-y divide-slate-100">
                  {data.upcomingDepartures.slice(0, DEPARTURES_SHOWN).map((s) => (
                    <li key={s.id}>
                      <Link to={`/admin/reservations?scheduleId=${s.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-100 text-center leading-none text-slate-700">
                          <span>
                            <span className="block text-[10px] font-semibold uppercase">{formatDate(s.departureDate, { month: 'short' })}</span>
                            <span className="block text-sm font-bold">{formatDate(s.departureDate, { day: 'numeric' })}</span>
                          </span>
                        </span>
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="block truncate font-medium text-slate-800">{s.tourPackage?.title}</span>
                          <span className="block text-xs text-slate-500">
                            {formatDate(s.departureDate, { weekday: 'short' })}
                            {s.departureTime && ` · ${formatTime(s.departureTime)}`}
                          </span>
                        </span>
                        <span className={`text-right text-xs tabular-nums ${s.reservedSlots > 0 ? 'font-semibold text-brand-700' : 'text-slate-400'}`}>{s.reservedSlots} booked</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {data.upcomingDepartures.length > DEPARTURES_SHOWN && (
                  <Link to="/admin/schedules" className="block border-t border-slate-100 px-5 py-3 text-center text-sm font-semibold text-sea-700 hover:bg-slate-50">
                    See all {data.upcomingDepartures.length} departures
                  </Link>
                )}
              </>
            )}
          </Panel>

          {data.popularPackages.length > 0 && (
            <Panel title={<><PanelIcon icon={Trophy} />Most booked tours</>} padded={false}>
              <ul className="divide-y divide-slate-100">
                {data.popularPackages.map((p) => (
                  <li key={p.tourPackage.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-800">{p.tourPackage.title}</span>
                      <span className="block text-xs text-slate-500">
                        {p.bookings} reservation(s) · {p.travelers} traveler(s)
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums text-brand-700">{peso(p.bookingValue)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="min-w-0 space-y-6 xl:col-span-2 xl:col-start-1 xl:row-start-1">
          <Panel
            title={<><PanelIcon icon={BarChart3} />{series === 'bookings' ? 'Reservations per month' : 'Payments received per month (net of refunds)'}</>}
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

          <Panel title={<><PanelIcon icon={ClipboardList} />Latest reservations</>} actions={<Link to="/admin/reservations" className="text-sm font-semibold text-sea-700 hover:underline">View all</Link>} padded={false}>
            {data.recentBookings.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">No reservations yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.recentBookings.map((b) => (
                  <li key={b.id}>
                    <Link to={`/admin/reservations/${b.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-800">
                          {b.contactName} <span className="font-normal text-slate-500">· {b.numTravelers} pax</span>
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          <span className="font-mono text-brand-700">{b.referenceNo}</span> · {b.tourPackage?.title} · {formatDate(b.travelDate)}
                        </span>
                      </span>
                      <StatusBadge status={b.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  )
}
