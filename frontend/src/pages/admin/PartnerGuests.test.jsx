import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { mockGet } from '../../test/mockApi'
import { adminUser, tourCard, trackedBooking } from '../../test/fixtures'
import ReservationsPage from './ReservationsPage'
import ReservationDetailPage from './ReservationDetailPage'
import { addDaysYmd, todayYmd } from '../../lib/dates'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const agency = 'Island Hoppers Travel'
const partnerBooking = (o = {}) => ({
  ...trackedBooking({ status: 'CONFIRMED', travelDate: addDaysYmd(todayYmd(), -1), totalAmount: '0.00', amountPaid: '0.00', balance: '0.00', depositAmount: '0.00', depositDue: '0.00', unitPrice: '0.00', contactEmail: null, contactPhone: '', ...o }),
  partnerAgency: agency,
  adminNotes: null,
  hasReview: false,
  statusHistory: [{ fromStatus: null, toStatus: 'CONFIRMED', remarks: `Added by staff: guest of ${agency}`, createdAt: '2026-12-26T02:00:00.000Z', changedBy: { name: 'Ana Staff' } }],
})

describe('Adding a guest from another agency', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends the guest with the agency and opens the new reservation', async () => {
    const user = userEvent.setup()
    mockGet(api, {
      '/admin/tours': { data: [{ ...tourCard, id: 1, status: 'ACTIVE' }] },
      '/admin/bookings': { data: [], meta: { page: 1, totalPages: 1, total: 0 } },
      '/admin/partner-agencies': { data: [agency] },
      '/admin/tours/1': { data: { ...tourCard, id: 1, dailyDepartures: true, dailyDepartureTimes: ['07:00'], offersJoiners: true, offersPrivate: false } },
      '/admin/bookings/55': { data: partnerBooking({ id: 55 }) },
    })
    api.post.mockResolvedValue({ data: { success: true, data: { id: 55, referenceNo: 'OIP-261226-PART01' } } })
    renderAt(
      '/admin/reservations',
      <>
        <Route path="/admin/reservations" element={<ReservationsPage />} />
        <Route path="/admin/reservations/:id" element={<p>Reservation page</p>} />
      </>,
      { auth: fakeAuth(adminUser) },
    )
    await user.click(await screen.findByRole('button', { name: 'Add partner guest' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a guest from another agency' })
    // Required fields first.
    await user.click(within(dialog).getByRole('button', { name: 'Add guest' }))
    expect(await within(dialog).findByText('Enter the agency’s name')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('Agency they came from'), agency)
    await user.selectOptions(within(dialog).getByLabelText('Tour or van transfer', { selector: 'select' }), '1')
    const pax = within(dialog).getByLabelText('Travelers')
    await user.clear(pax)
    await user.type(pax, '3')
    await user.type(within(dialog).getByLabelText('Guest’s name'), 'Lena Fischer')
    await user.click(within(dialog).getByRole('button', { name: 'Add guest' }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/admin/bookings/partner', { partnerAgency: agency, tourPackageId: 1, travelDate: todayYmd(), numTravelers: 3, contact: { name: 'Lena Fischer' } }),
    )
    expect(await screen.findByText('Reservation page')).toBeInTheDocument()
  })

  it('marks partner guests in the list without amounts', async () => {
    mockGet(api, { '/admin/tours': { data: [] }, '/admin/bookings': { data: [partnerBooking()], meta: { page: 1, totalPages: 1, total: 1 } } })
    renderAt('/admin/reservations', <Route path="/admin/reservations" element={<ReservationsPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByText(agency)).toBeInTheDocument()
    expect(screen.getByText('Not tracked')).toBeInTheDocument()
    expect(screen.queryByText('Paid in full')).not.toBeInTheDocument()
  })
})

describe('A partner guest’s reservation page', () => {
  beforeEach(() => vi.clearAllMocks())
  const open = (booking) => {
    mockGet(api, { '/admin/bookings/10': { data: booking } })
    return renderAt('/admin/reservations/10', <Route path="/admin/reservations/:id" element={<ReservationDetailPage />} />, { auth: fakeAuth(adminUser) })
  }

  it('shows the agency instead of payments', async () => {
    open(partnerBooking())
    expect(await screen.findByText(`Guest of ${agency}`)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Partner agency' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record payment' })).not.toBeInTheDocument()
    expect(screen.getByText('No email given')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copy review link' })).not.toBeInTheDocument() // not completed yet
  })

  it('after the tour, copies a link to the review form', async () => {
    const user = userEvent.setup()
    const url = 'https://on-itpalawan.com/review/abc123abc123abc123abc1'
    api.post.mockResolvedValue({ data: { success: true, data: { url } } })
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    open(partnerBooking({ status: 'COMPLETED' }))
    await user.click(await screen.findByRole('button', { name: 'Copy review link' }))
    expect(api.post).toHaveBeenCalledWith('/admin/bookings/10/review-link')
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(url))
    expect(screen.getByLabelText('Review link')).toHaveValue(url)
  })

  it('says when every traveler already reviewed', async () => {
    open({ ...partnerBooking({ status: 'COMPLETED' }), numTravelers: 2, hasReview: true, reviewCount: 2 })
    expect(await screen.findByText(/All 2 travelers left a review/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copy review link' })).not.toBeInTheDocument()
  })
})
