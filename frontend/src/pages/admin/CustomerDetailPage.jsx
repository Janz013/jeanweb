import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Mail, Phone, ShieldOff } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useAuth } from '../../context/auth'
import { useToast } from '../../context/toast'
import { AdminHeader, Btn, Modal, Panel, Stat, StatStrip, Table } from '../../components/admin/ui'
import { FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import StatusBadge from '../../components/booking/StatusBadge'
import { ErrorState, Loading } from '../../components/ui/States'
import AdminNotFound from './AdminNotFound'
import { formatDate, peso } from '../../lib/format'

const ACTIVE = (b, today) => b.status === 'PENDING' || (b.status === 'CONFIRMED' && b.travelDate >= today)

/** Data Privacy Act: erase this person's details when they ask (admins only). */
function EraseCustomer({ customer }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const { notify } = useToast()
  const navigate = useNavigate()
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })
  const active = customer.bookings.filter((b) => ACTIVE(b, today))
  const close = () => {
    setOpen(false)
    setTyped('')
    setError(null)
  }
  const erase = async () => {
    setBusy(true)
    setError(null)
    try {
      await api.post('/admin/customers/erase', { email: customer.email, confirm: true })
      notify('Personal details erased')
      navigate('/admin/customers', { replace: true })
    } catch (err) {
      setError(err.message || 'Could not erase the details')
      setBusy(false)
    }
  }
  return (
    <Panel title="Privacy" className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-2xl text-sm text-slate-600">
          If this customer asks you to delete their information, erase their name, email, phone, pick-up locations, notes and messages here. Amounts and payments stay in your records, without their name.
        </p>
        <Btn variant="danger" onClick={() => setOpen(true)}>
          <ShieldOff size={16} aria-hidden /> Erase personal details
        </Btn>
      </div>
      {open && (
        <Modal
          title="Erase this customer’s personal details?"
          onClose={close}
          footer={
            <>
              <Btn variant="outline" onClick={close}>Keep</Btn>
              <Btn variant="dangerSolid" disabled={busy || active.length > 0 || typed.trim().toUpperCase() !== 'ERASE'} onClick={erase}>
                {busy ? 'Erasing…' : 'Erase for good'}
              </Btn>
            </>
          }
        >
          <FormAlert>{error}</FormAlert>
          {active.length > 0 ? (
            <p className="text-sm text-slate-700">
              {customer.name} still has an active reservation ({active.map((b) => b.referenceNo).join(', ')}). Cancel or complete it first, then erase their details.
            </p>
          ) : (
            <div className="space-y-3 text-sm text-slate-700">
              <p>
                This erases what we hold about <strong>{customer.email}</strong>: {customer.bookingCount} reservation{customer.bookingCount === 1 ? '' : 's'}, their travelers, and any messages they sent. Their private reservation links stop working. <strong>This cannot be undone.</strong>
              </p>
              <label className="block">
                <span className="mb-1 block font-medium">Type ERASE to confirm</span>
                <input value={typed} onChange={(e) => setTyped(e.target.value)} className={inputCls(false)} autoComplete="off" />
              </label>
            </div>
          )}
        </Modal>
      )}
    </Panel>
  )
}

export default function CustomerDetailPage() {
  const [sp] = useSearchParams()
  const email = sp.get('email') ?? ''
  const { user } = useAuth()
  const { data: c, loading, error, reload } = useApi(email ? '/admin/customers/detail' : null, { email })
  usePageTitle(c?.name ?? 'Customer')
  if (!email || error?.status === 404 || error?.status === 422) return <AdminNotFound what="customer" />
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !c) return <Loading className="min-h-[50vh]" />
  const travelers = c.bookings.filter((b) => !['CANCELLED', 'REJECTED'].includes(b.status)).reduce((n, b) => n + b.numTravelers, 0)
  return (
    <>
      <AdminHeader back={{ to: '/admin/customers', label: 'All customers' }} title={c.name} />
      <div className="mb-3 flex flex-wrap gap-x-4 text-sm sm:mb-6 sm:gap-y-4">
        <a href={`mailto:${c.email}`} className="inline-flex items-center gap-2 text-sea-700 hover:underline max-sm:py-2">
          <Mail size={16} aria-hidden /> {c.email}
        </a>
        {c.phone && (
          <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-2 text-sea-700 hover:underline max-sm:py-2">
            <Phone size={16} aria-hidden /> {c.phone}
          </a>
        )}
      </div>
      <StatStrip className="mb-4 grid-cols-3 sm:mb-5">
        <Stat label="Reservations" value={c.bookingCount} />
        <Stat label="Travelers" value={travelers} hint="Not cancelled" />
        <Stat label="Total paid" value={peso(c.totalPaid)} />
      </StatStrip>
      <Panel title="Reservations" padded={false}>
        <Table caption="Reservations from this customer" head={['Reference', 'Tour', 'Travel date', { label: 'Pax', className: 'text-right' }, { label: 'Total', className: 'text-right' }, { label: 'Balance', className: 'text-right' }, 'Status', 'Payment']}>
          {c.bookings.map((b) => (
            <tr key={b.id} className="hover:bg-slate-50">
              <td className="px-4 py-3">
                <Link to={`/admin/reservations/${b.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-700 hover:underline">
                  {b.referenceNo}
                </Link>
              </td>
              <td className="rt-wide rt-bare px-4 py-3">{b.tourPackage?.title}</td>
              <td className="rt-third px-4 py-3">{formatDate(b.travelDate)}</td>
              <td className="rt-third px-4 py-3 text-right tabular-nums">{b.numTravelers}</td>
              <td className="rt-third px-4 py-3 text-right tabular-nums">{peso(b.totalAmount)}</td>
              <td className="rt-third px-4 py-3 text-right tabular-nums">{peso(b.balance)}</td>
              <td className="rt-corner px-4 py-3">
                <StatusBadge status={b.status} />
              </td>
              <td className="rt-third px-4 py-3">
                <StatusBadge status={b.paymentStatus} kind="payment" />
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
      {user?.role === 'ADMIN' && <EraseCustomer customer={c} />}
    </>
  )
}
