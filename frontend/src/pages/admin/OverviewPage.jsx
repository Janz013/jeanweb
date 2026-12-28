import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, MessageSquareWarning, CheckCircle2, ChevronRight, ClipboardList, MapPinned, MessageSquare, Star } from 'lucide-react'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useAuth } from '../../context/auth'
import { BtnLink, Panel, Stat, StatStrip, TourThumb } from '../../components/admin/ui'
import MonthlyChart from '../../components/admin/MonthlyChart'
import StatusBadge from '../../components/booking/StatusBadge'
import Photo from '../../components/ui/Photo'
import { ErrorState, Loading } from '../../components/ui/States'
import { formatDate, formatLongDate, formatTime, parseYmd, peso, plural } from '../../lib/format'

/** Each kind of task keeps its own colour, so a glance tells money, cancellations and messages apart. */
const ATTENTION_TONE = {
  sea: 'bg-sea-50 text-sea-700',
  red: 'bg-rose-50 text-rose-600',
  amber: 'bg-amber-50 text-amber-600',
  brand: 'bg-brand-50 text-brand-600',
  slate: 'bg-slate-100 text-slate-500',
}

function Attention({ attention }) {
  const items = [
    { n: attention.paymentClaims ?? 0, label: (n) => (n === 1 ? 'customer says they paid: check and record' : 'customers say they paid: check and record'), to: '/admin/reservations?flag=payment_claim', icon: BadgeCheck, tone: 'sea' },
    { n: attention.cancelRequests ?? 0, label: (n) => `cancellation ${n === 1 ? 'request' : 'requests'} to decide`, to: '/admin/reservations?flag=cancel_request', icon: MessageSquareWarning, tone: 'red' },
    { n: attention.pendingReservations, label: (n) => `${n === 1 ? 'reservation' : 'reservations'} waiting for confirmation`, to: '/admin/reservations?status=PENDING', icon: ClipboardList, tone: 'amber' },
    { n: attention.newInquiries, label: (n) => `new ${n === 1 ? 'inquiry' : 'inquiries'}`, to: '/admin/inquiries', icon: MessageSquare, tone: 'brand' },
    { n: attention.pendingReviews, label: (n) => `${n === 1 ? 'review' : 'reviews'} to approve`, to: '/admin/reviews?status=PENDING', icon: Star, tone: 'slate' },
  ].filter((i) => i.n > 0)
  if (!items.length)
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <CheckCircle2 size={18} className="text-emerald-600" aria-hidden /> Nothing needs your attention right now.
      </p>
    )
  return (
    <ul className="-mx-2 space-y-1">
      {items.map(({ n, label, to, icon: Icon, tone }) => (
        <li key={to}>
          <Link to={to} className="group flex items-center gap-3 rounded-lg px-2 py-2 text-sm leading-snug text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-sea-500">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${ATTENTION_TONE[tone]}`}>
              <Icon size={16} aria-hidden />
            </span>
            <span className="flex-1">
              <span className="font-semibold tabular-nums text-slate-900">{n}</span> {label(n)}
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

/** "Today", "Tomorrow" or the short weekday, for a departure date compared with the agency's today. */
function dayName(ymd, today) {
  const day = String(ymd).slice(0, 10)
  const t = parseYmd(today)
  if (!t) return formatDate(day, { weekday: 'short' })
  const next = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)
  const tomorrow = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
  if (day === String(today).slice(0, 10)) return 'Today'
  if (day === tomorrow) return 'Tomorrow'
  return formatDate(day, { weekday: 'short' })
}

/** The next departure that has guests (or simply the next one), shown with the tour's own photo. */
function NextOut({ departures, today }) {
  const next = departures.find((d) => d.reservedSlots > 0) ?? departures[0]
  if (!next) return null
  return (
    <Link to={`/admin/reservations?scheduleId=${next.id}`} className="group relative block h-32 bg-brand-800 sm:h-40 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white md:h-auto md:min-h-48">
      <Photo src={next.tourPackage?.coverImageUrl} alt="" width={800} variant={next.tourPackage?.id} className="absolute inset-0 h-full w-full" />
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-brand-900/90 px-4 py-3 text-white">
        <span className="min-w-0">
          <span className="block text-xs text-brand-100">
            Next departure: {dayName(next.departureDate, today)}
            {next.departureTime && `, ${formatTime(next.departureTime)}`}
          </span>
          <span className="block truncate font-display font-bold group-hover:underline">{next.tourPackage?.title}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{next.reservedSlots} booked</span>
      </span>
    </Link>
  )
}

export default function OverviewPage() {
  usePageTitle('Admin overview')
  const { user } = useAuth()
  const { data, loading, error, reload } = useApi('/admin/stats')
  const [series, setSeries] = useState('bookings')
  const [asTable, setAsTable] = useState(false)

  if (loading) return <Loading className="min-h-[50vh]" />
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return null
  const r = data.reservations

  return (
    <>
      <section className="admin-card mb-4 grid sm:mb-5 overflow-hidden md:grid-cols-[1fr_minmax(0,24rem)]">
        <div className="flex flex-col justify-center px-4 py-4 sm:px-7 sm:py-7">
          <h1 className="text-xl font-bold sm:text-2xl text-brand-800">Good day, {user?.firstName ?? 'there'}</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {formatLongDate(data.today)}
            {' · '}
            {r.pending > 0 ? (
              <>
                <span className="font-semibold text-slate-900">{r.pending}</span> reservation{r.pending === 1 ? '' : 's'} waiting for confirmation
              </>
            ) : (
              'All reservations are reviewed'
            )}
            {' · '}
            <span className="font-semibold text-slate-900">{data.upcomingDepartures.length}</span> departure{data.upcomingDepartures.length === 1 ? '' : 's'} in the next 7 days
          </p>
          <div className="mt-4 flex flex-wrap gap-2 max-sm:*:flex-1 max-sm:*:whitespace-nowrap max-sm:*:px-3 sm:mt-5">
            {r.pending > 0 && (
              <BtnLink to="/admin/reservations?status=PENDING">
                <ClipboardList size={16} className="max-sm:hidden" aria-hidden /> Review reservations ({r.pending})
              </BtnLink>
            )}
            <BtnLink to="/admin/tours/new" variant="outline">
              <MapPinned size={16} className="max-sm:hidden" aria-hidden /> Add a tour
            </BtnLink>
          </div>
        </div>
        <NextOut departures={data.upcomingDepartures} today={data.today} />
      </section>

      <StatStrip className="grid-cols-2 xl:grid-cols-4">
        <Stat label="Pending reservations" value={r.pending} hint={`${r.confirmed} confirmed · ${r.total} in total`} to="/admin/reservations?status=PENDING" />
        <Stat label="Payments this month" value={peso(data.revenue.thisMonth)} hint={`${peso(data.revenue.total)} recorded in total`} />
        <Stat label="Outstanding balances" value={peso(data.revenue.outstanding)} hint="Active reservations not fully paid" alert={Number(data.revenue.outstanding) > 0} to="/admin/reservations?paymentStatus=UNPAID" />
        <Stat label="Customers" value={data.customers} hint={`${plural(data.tourPackages.active, 'active tour')} · ${plural(data.destinations.active, 'destination')}`} to="/admin/customers" />
      </StatStrip>
      {data.revenue.note && <p className="mt-2.5 text-xs text-slate-500">{data.revenue.note}</p>}

      {/* Two columns that stack on their own, so a short panel never leaves a gap beside a tall one.
          The side column comes first in the page so phones show what needs doing before the chart. */}
      <div className="mt-4 grid grid-cols-1 items-start gap-4 sm:mt-5 sm:gap-5 xl:grid-cols-3">
        <div className="min-w-0 space-y-4 sm:space-y-5 xl:col-start-3 xl:row-start-1">
          <Panel title="Needs attention">
            <Attention attention={data.attention} />
          </Panel>

          <Panel title="Next 7 days" padded={false} actions={<Link to="/admin/schedules?view=calendar" className="text-sm font-semibold text-sea-700 hover:underline max-sm:-my-2 max-sm:py-2.5">Calendar</Link>}>
            {data.upcomingDepartures.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">No departures in the next 7 days.</p>
            ) : (
              <>
                <ul className="divide-y divide-slate-100">
                  {data.upcomingDepartures.slice(0, DEPARTURES_SHOWN).map((s) => {
                    const when = dayName(s.departureDate, data.today)
                    const soon = when === 'Today' || when === 'Tomorrow'
                    return (
                    <li key={s.id}>
                      <Link to={`/admin/reservations?scheduleId=${s.id}`} className="flex items-center gap-3 px-4 py-3 sm:px-5 transition hover:bg-sea-50 focus-visible:bg-sea-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sea-500">
                        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg text-center leading-none ${when === 'Today' ? 'bg-sea-600 text-white' : soon ? 'bg-sea-50 text-sea-800' : 'bg-slate-100 text-slate-700'}`}>
                          <span>
                            <span className="block text-[10px] font-semibold uppercase">{formatDate(s.departureDate, { month: 'short' })}</span>
                            <span className="block text-sm font-bold">{formatDate(s.departureDate, { day: 'numeric' })}</span>
                          </span>
                        </span>
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="block truncate font-medium text-slate-800">{s.tourPackage?.title}</span>
                          <span className="block text-xs text-slate-500">
                            <span className={soon ? 'font-semibold text-sea-700' : ''}>{when}</span>
                            {s.departureTime && ` · ${formatTime(s.departureTime)}`}
                          </span>
                        </span>
                        <span className={`text-right text-xs tabular-nums ${s.reservedSlots > 0 ? 'font-semibold text-brand-700' : 'text-slate-500'}`}>{s.reservedSlots} booked</span>
                      </Link>
                    </li>
                    )
                  })}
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
            <Panel title="Most booked tours" padded={false}>
              <ul className="divide-y divide-slate-100">
                {data.popularPackages.map((p) => (
                  <li key={p.tourPackage.id} className="flex items-center gap-3 px-4 py-3 sm:px-5 text-sm">
                    <TourThumb tour={p.tourPackage} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-800">{p.tourPackage.title}</span>
                      <span className="block text-xs text-slate-500">
                        {plural(p.bookings, 'reservation')} · {plural(p.travelers, 'traveler')}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums text-brand-700">{peso(p.bookingValue)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-5 xl:col-span-2 xl:col-start-1 xl:row-start-1">
          <Panel
            title={series === 'bookings' ? 'Reservations per month' : 'Payments received per month (net of refunds)'}
            actions={
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable} className="rounded-md px-1.5 py-1 text-xs font-semibold text-sea-700 max-sm:py-2.5 hover:bg-slate-50 hover:underline focus-visible:outline-2 focus-visible:outline-sea-500">
                  {asTable ? 'Chart' : 'Table'}
                </button>
                <div className="flex rounded-lg bg-brand-100 p-0.5 text-xs font-medium" role="group" aria-label="Show">
                  {[
                    ['bookings', 'Reservations'],
                    ['revenue', 'Payments'],
                  ].map(([k, l]) => (
                    <button key={k} type="button" aria-pressed={series === k} onClick={() => setSeries(k)} className={`rounded-md px-3 py-1.5 transition max-sm:py-2.5 focus-visible:outline-2 focus-visible:outline-sea-500 ${series === k ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            }
          >
            {series === 'bookings' ? (
              <MonthlyChart data={data.monthly} valueKey="bookings" label="Reservations" integer asTable={asTable} current={String(data.today).slice(0, 7)} />
            ) : (
              <MonthlyChart data={data.monthly} valueKey="revenue" label="Payments" format={(v) => peso(Math.round(v))} asTable={asTable} current={String(data.today).slice(0, 7)} />
            )}
          </Panel>

          <Panel title="Latest reservations" actions={<Link to="/admin/reservations" className="text-sm font-semibold text-sea-700 hover:underline max-sm:-my-2 max-sm:py-2.5">View all</Link>} padded={false}>
            {data.recentBookings.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">No reservations yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.recentBookings.map((b) => (
                  <li key={b.id}>
                    {/* Name and status share the first line, so the second (reference, tour, date) gets the full width. */}
                    <Link to={`/admin/reservations/${b.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-sea-50 focus-visible:bg-sea-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sea-500 sm:px-5">
                      <TourThumb tour={b.tourPackage} />
                      <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-medium text-slate-800">
                          {b.contactName} <span className="font-normal text-slate-500">· {b.numTravelers} pax</span>
                        </span>
                        <StatusBadge status={b.status} />
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        <span className="font-mono text-brand-700">{b.referenceNo}</span> · {b.tourPackage?.title} · {formatDate(b.travelDate)}
                      </span>
                      </span>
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
