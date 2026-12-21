import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { mockGet } from '../../test/mockApi'
import { adminUser, trackedBooking } from '../../test/fixtures'
import ReservationsPage from './ReservationsPage'
import TripDetailPage from './TripDetailPage'
import { addDaysYmd, todayYmd } from '../../lib/dates'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const REF = 'OIP-261222-TR1P2X'
const tripRef = { id: 7, referenceNo: REF, tours: 2 }
const line = (n, extra = {}) =>
  trackedBooking({ id: 20 + n, referenceNo: `${REF}-${n}`, travelDate: addDaysYmd(todayYmd(), 5 + n), trip: tripRef, ...extra })
const trip = (bookings = [line(1), line(2, { totalAmount: '3000.00', balance: '3000.00', numTravelers: 1 })]) => ({
  id: 7,
  referenceNo: REF,
  contactName: 'Maria Santos',
  contactEmail: 'maria@example.com',
  contactPhone: '0917 555 0101',
  createdAt: '2026-12-22T02:00:00.000Z',
  status: 'PENDING',
  paymentStatus: 'UNPAID',
  totalAmount: '8000.00',
  amountPaid: '0.00',
  balance: '8000.00',
  travelers: 3,
  bookings,
})

describe('Reservations list: tours reserved together', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows a cart reservation as one row with its tours under it, and confirms all at once', async () => {
    const user = userEvent.setup()
    const single = trackedBooking({ id: 9, referenceNo: 'OIP-261220-SNGL22', trip: null })
    mockGet(api, { '/admin/tours': { data: [] }, '/admin/bookings': { data: [line(1), line(2), single], meta: { page: 1, totalPages: 1, total: 3 } } })
    api.patch.mockResolvedValue({ data: { success: true, message: 'Reservation confirmed', data: trip() } })
    renderAt('/admin/reservations', <Route path="/admin/reservations" element={<ReservationsPage />} />, { auth: fakeAuth(adminUser) })

    const head = await screen.findByRole('link', { name: REF })
    expect(head).toHaveAttribute('href', '/admin/trips/7')
    const headRow = head.closest('tr')
    expect(within(headRow).getByText('2 tours')).toBeInTheDocument()
    expect(within(headRow).getByText('₱10,000')).toBeInTheDocument() // total
    expect(within(headRow).getByText('₱10,000 due')).toBeInTheDocument() // balance, under it
    expect(screen.getByRole('link', { name: '└ -1' })).toHaveAttribute('href', '/admin/reservations/21')
    expect(screen.getByRole('link', { name: '└ -2' })).toBeInTheDocument()
    // Tour lines are handled through the whole reservation, single reservations as before.
    expect(screen.queryByRole('button', { name: `Confirm ${REF}-1` })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm OIP-261220-SNGL22' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: `Confirm all of ${REF}` }))
    expect(api.patch).toHaveBeenCalledWith('/admin/trips/7/status', { status: 'CONFIRMED' })
  })
})

describe('TripDetailPage', () => {
  beforeEach(() => vi.clearAllMocks())
  const open = () => renderAt('/admin/trips/7', <Route path="/admin/trips/:id" element={<TripDetailPage />} />, { auth: fakeAuth(adminUser) })

  it('shows the reservation, its tours and the total balance', async () => {
    mockGet(api, { '/admin/trips/7': { data: trip() } })
    open()
    expect(await screen.findByRole('heading', { name: REF })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All reservations' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Underground River Tour' }).map((a) => a.getAttribute('href'))).toEqual(['/admin/reservations/21', '/admin/reservations/22'])
    expect(screen.getByTestId('trip-balance')).toHaveTextContent('₱8,000')
    expect(screen.getByRole('link', { name: /Print slip/ })).toHaveAttribute('href', expect.stringMatching(/\/admin\/trips\/7\/print$/))
    expect(screen.getByRole('button', { name: /Confirm all/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mark completed/ })).not.toBeInTheDocument()
  })

  it('records one payment for the whole reservation', async () => {
    const user = userEvent.setup()
    mockGet(api, { '/admin/trips/7': { data: trip() } })
    api.post.mockResolvedValue({ data: { success: true, message: 'Payment recorded', data: { ...trip(), amountPaid: '8000.00', balance: '0.00', paymentStatus: 'PAID' } } })
    open()
    await user.click(await screen.findByRole('button', { name: /Record payment/ }))
    const dialog = await screen.findByRole('dialog', { name: `Record payment: ${REF}` })
    expect(within(dialog).getByLabelText('Amount (₱)')).toHaveValue('8000.00')
    await user.selectOptions(within(dialog).getByLabelText('Method', { selector: 'select' }), 'GCASH')
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/trips/7/payments', expect.objectContaining({ type: 'PAYMENT', amount: '8000.00', method: 'GCASH' })))
    expect(await screen.findByTestId('trip-balance')).toHaveTextContent('₱0')
  })

  it('rejecting the reservation asks for a reason', async () => {
    const user = userEvent.setup()
    mockGet(api, { '/admin/trips/7': { data: trip() } })
    api.patch.mockResolvedValue({ data: { success: true, message: 'Reservation rejected', data: trip() } })
    open()
    await user.click(await screen.findByRole('button', { name: /^Reject$/ }))
    const dialog = await screen.findByRole('dialog', { name: `Reject: ${REF}` })
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }))
    expect(await within(dialog).findByText('Please give a reason')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/Reason/), 'Boats fully booked')
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }))
    expect(api.patch).toHaveBeenCalledWith('/admin/trips/7/status', { status: 'REJECTED', remarks: 'Boats fully booked' })
  })
})
