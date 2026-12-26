import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { apiError, mockGet } from '../../test/mockApi'
import { adminUser, staffUser, trackedBooking } from '../../test/fixtures'
import ReservationDetailPage from './ReservationDetailPage'
import PaymentsPage from './PaymentsPage'
import InquiryDetailPage from './InquiryDetailPage'
import InquiriesPage from './InquiriesPage'
import ReportsPage from './ReportsPage'
import NotificationBell from '../../components/admin/NotificationBell'
import { todayYmd } from '../../lib/dates'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const location = () => screen.getByTestId('location').textContent
const payment = (o = {}) => ({ id: 7, type: 'PAYMENT', amount: '1000.00', method: 'GCASH', paymentDate: '2026-12-10', transactionReference: 'GC-123', notes: null, isVoided: false, recordedBy: { id: 2, name: 'Staff Member' }, updatedBy: null, voidedBy: null, voidReason: null, createdAt: '2026-12-10T02:00:00.000Z', ...o })
const booking = (o = {}) => ({ ...trackedBooking({ travelDate: '2027-01-20', ...o }), adminNotes: null })

describe('Recording payments on a reservation', () => {
  beforeEach(() => vi.clearAllMocks())
  const open = (b, user = adminUser) => {
    mockGet(api, { '/admin/bookings/10': { data: b } })
    return renderAt('/admin/reservations/10', <Route path="/admin/reservations/:id" element={<ReservationDetailPage />} />, { auth: fakeAuth(user) })
  }

  it('records a payment: defaults to the 50% deposit, refuses more than the balance, then shows the new totals', async () => {
    const user = userEvent.setup()
    const paid = booking({ amountPaid: '1500.00', balance: '3500.00', paymentStatus: 'PARTIALLY_PAID', payments: [payment({ amount: '1500.00' })] })
    api.post.mockResolvedValue({ data: { success: true, data: { payment: payment(), booking: {} }, message: 'Payment recorded' } })
    open(booking())
    await user.click(await screen.findByRole('button', { name: /Record payment/ }))
    const dialog = await screen.findByRole('dialog', { name: /Record payment/ })
    const amount = within(dialog).getByLabelText(/Amount/)
    expect(amount).toHaveValue('2500.00')
    expect(within(dialog).getByLabelText(/Date received/, { selector: 'input' })).toHaveValue(todayYmd())

    await user.clear(amount)
    await user.type(amount, '6000')
    await user.selectOptions(within(dialog).getByLabelText('Method', { selector: 'select' }), 'GCASH')
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    expect(await within(dialog).findByText('Max ₱5,000')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    mockGet(api, { '/admin/bookings/10': { data: paid } })
    await user.clear(amount)
    await user.type(amount, '1500')
    await user.type(within(dialog).getByLabelText(/Transaction/), ' GC-999 ')
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/admin/bookings/10/payments', { type: 'PAYMENT', amount: '1500', method: 'GCASH', paymentDate: todayYmd(), transactionReference: 'GC-999', notes: null }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('₱3,500')).toBeInTheDocument() // new balance from the re-fetched reservation
  })

  it('shows the API’s field error next to the amount', async () => {
    const user = userEvent.setup()
    api.post.mockRejectedValue(apiError(422, 'Amount is more than the outstanding balance', [{ field: 'amount', message: 'Max ₱4,000.00' }]))
    open(booking())
    await user.click(await screen.findByRole('button', { name: /Record payment/ }))
    const dialog = await screen.findByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Method', { selector: 'select' }), 'CASH')
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    expect(await within(dialog).findByText('Max ₱4,000.00')).toBeInTheDocument()
  })

  it('staff can edit but not void; admins can void with a reason', async () => {
    const user = userEvent.setup()
    const b = booking({ amountPaid: '1000.00', balance: '4000.00', payments: [payment(), payment({ id: 8, isVoided: true, voidedBy: { id: 1, name: 'On-It Admin' }, voidReason: 'Typed twice' })] })
    const { unmount } = open(b, staffUser)
    expect(await screen.findByRole('button', { name: /Edit payment of ₱1,000/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Void/ })).not.toBeInTheDocument()
    expect(screen.getByText('Voided by On-It Admin: Typed twice')).toBeInTheDocument()
    expect(screen.getByText(/Only an admin can void/)).toBeInTheDocument()
    unmount()

    api.post.mockResolvedValue({ data: { success: true, data: {}, message: 'Payment voided' } })
    open(b, adminUser)
    await user.click(await screen.findByRole('button', { name: 'Void payment of ₱1,000' }))
    const dialog = await screen.findByRole('dialog', { name: /Void payment/ })
    await user.click(within(dialog).getByRole('button', { name: 'Void' }))
    expect(await within(dialog).findByText('Please give a reason')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Reason'), 'Wrong booking')
    await user.click(within(dialog).getByRole('button', { name: 'Void' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/payments/7/void', { reason: 'Wrong booking' }))
  })

  it('edits a payment with only the changed record’s own amount freed up', async () => {
    const user = userEvent.setup()
    api.patch.mockResolvedValue({ data: { success: true, data: {}, message: 'Payment updated' } })
    open(booking({ amountPaid: '1000.00', balance: '4000.00', payments: [payment()] }), staffUser)
    await user.click(await screen.findByRole('button', { name: /Edit payment/ }))
    const dialog = await screen.findByRole('dialog', { name: /Edit payment/ })
    expect(within(dialog).getByText(/Balance due: ₱5,000/)).toBeInTheDocument()
    const ref = within(dialog).getByLabelText(/Transaction/)
    await user.clear(ref)
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/admin/payments/7', { amount: '1000.00', method: 'GCASH', paymentDate: '2026-12-10', transactionReference: null, notes: null }))
  })

  it('a cancelled reservation can only be refunded, up to what was received', async () => {
    const user = userEvent.setup()
    open(booking({ status: 'CANCELLED', amountPaid: '2000.00', balance: '3000.00', payments: [payment({ amount: '2000.00' })] }))
    await screen.findByRole('button', { name: /Record refund/ })
    expect(screen.queryByRole('button', { name: /Record payment/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Record refund/ }))
    const dialog = await screen.findByRole('dialog', { name: /Record refund/ })
    expect(within(dialog).getByLabelText(/Amount/)).toHaveValue('2000.00')
    expect(within(dialog).getByText(/Up to ₱2,000 can be refunded/)).toBeInTheDocument()
  })
})

describe('PaymentsPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists payments with totals, and switches to balances due', async () => {
    const user = userEvent.setup()
    mockGet(api, {
      '/admin/payments': { data: [{ ...payment(), booking: { id: 10, referenceNo: 'OIP-261216-AB12CD', contactName: 'Maria Santos' } }], meta: { page: 1, totalPages: 1, total: 1, totals: { payments: '1000.00', refunds: '0.00', net: '1000.00' } } },
      '/admin/payments/outstanding': { data: [booking({ status: 'CONFIRMED', amountPaid: '1000.00', balance: '4000.00' })], meta: { page: 1, totalPages: 1, total: 1 } },
      '/admin/tours': { data: [] },
    })
    renderAt('/admin/payments', <Route path="/admin/payments" element={<PaymentsPage />} />, { auth: fakeAuth(staffUser) })
    expect(await screen.findByText('GC-123')).toBeInTheDocument()
    expect(screen.getByText('Received').nextSibling).toHaveTextContent('₱1,000')
    expect(screen.queryByRole('button', { name: /Void/ })).not.toBeInTheDocument() // staff

    await user.click(screen.getByRole('tab', { name: 'Balances due' }))
    expect(await screen.findByText('₱4,000')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/admin/payments/outstanding', { params: { limit: 25, page: undefined, tourPackageId: undefined, from: undefined, to: undefined } })
    expect(location()).toBe('/admin/payments?tab=due')
  })
})

describe('InquiryDetailPage', () => {
  beforeEach(() => vi.clearAllMocks())
  const inquiry = { id: 4, name: 'Ana Cruz', email: 'ana@example.com', phone: null, subject: 'Group rates', message: 'Do you have group rates?', status: 'NEW', response: null, respondedAt: null, isArchived: false, archivedAt: null, assignedTo: null, createdAt: '2026-12-16T02:00:00.000Z' }

  it('replies (and resolves), and assigns only to active staff', async () => {
    const user = userEvent.setup()
    mockGet(api, {
      '/admin/inquiries/4': { data: inquiry },
      '/admin/inquiries': { data: [inquiry], meta: { page: 1, totalPages: 1, statusCounts: { NEW: 1 } } },
      '/admin/staff': { data: [{ id: 2, fullName: 'Staff Member', status: 'ACTIVE' }, { id: 3, fullName: 'Old Staff', status: 'INACTIVE' }] },
    })
    api.patch.mockImplementation(async (_url, body) => ({ data: { success: true, data: { ...inquiry, ...(body.response && { response: body.response, respondedAt: '2026-12-16T03:00:00.000Z', status: 'RESOLVED' }), ...(body.assignedToId && { assignedTo: { id: 2, name: 'Staff Member' } }) } } }))
    renderAt('/admin/inquiries/4', <Route path="/admin/inquiries/:id" element={<InquiryDetailPage />} />, { auth: fakeAuth(staffUser) })
    expect(await within(await screen.findByRole('log', { name: 'Conversation' })).findByText('Do you have group rates?')).toBeInTheDocument()

    const assign = within(screen.getByRole('region', { name: 'Inquiry details' })).getByLabelText(/^Assigned to/, { selector: 'select' })
    await waitFor(() => expect(within(assign).getByRole('option', { name: 'Staff Member', hidden: true })).toBeInTheDocument())
    expect(within(assign).queryByRole('option', { name: 'Old Staff', hidden: true })).not.toBeInTheDocument()
    await user.selectOptions(assign, '2')
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/admin/inquiries/4', { assignedToId: 2 }))

    await user.click(screen.getByRole('button', { name: /Send reply/ }))
    expect(await screen.findByText('Write a reply first')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Message to Ana Cruz/), 'Yes, 10% off for 10+ pax.')
    await user.click(screen.getByRole('button', { name: /Send reply/ }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/admin/inquiries/4', { response: 'Yes, 10% off for 10+ pax.', status: 'RESOLVED' }))
    // The reply appears in the conversation as our message.
    const log = screen.getByRole('log', { name: 'Conversation' })
    expect(await within(log).findByText('Yes, 10% off for 10+ pax.')).toBeInTheDocument()
    expect(within(log).getByText('Do you have group rates?')).toBeInTheDocument()
  })

  it('shows every reply in order, ours on the right with who sent it', async () => {
    const replies = [
      { id: 1, body: 'Yes, 10% off.', createdAt: '2026-12-16T03:00:00.000Z', sentBy: 'Staff Member' },
      { id: 2, body: 'Shall I hold 15 seats?', createdAt: '2026-12-16T04:00:00.000Z', sentBy: 'On-It Admin' },
    ]
    mockGet(api, {
      '/admin/inquiries/4': { data: { ...inquiry, status: 'IN_PROGRESS', response: replies[1].body, replies } },
      '/admin/inquiries': { data: [{ ...inquiry, response: replies[1].body }], meta: { page: 1, totalPages: 1, statusCounts: {} } },
      '/admin/staff': { data: [] },
    })
    renderAt('/admin/inquiries/4', <Route path="/admin/inquiries/:id" element={<InquiryDetailPage />} />, { auth: fakeAuth(staffUser) })
    const log = await screen.findByRole('log', { name: 'Conversation' })
    await within(log).findByText('Shall I hold 15 seats?')
    const texts = within(log).getAllByText(/10% off|hold 15 seats|group rates\?/).map((el) => el.textContent)
    expect(texts.at(-2)).toContain('Yes, 10% off.')
    expect(texts.at(-1)).toContain('Shall I hold 15 seats?')
    expect(within(log).getByText(/On-It Admin · Emailed/)).toBeInTheDocument()
    // The conversation list beside it shows "You:" and the latest reply.
    expect(screen.getByRole('region', { name: 'Conversations' })).toHaveTextContent('You: Shall I hold 15 seats?')
  })
})

describe('InquiriesPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists conversations like a messenger and filters by status', async () => {
    const user = userEvent.setup()
    const rows = [
      { id: 4, name: 'Ana Cruz', email: 'ana@example.com', subject: 'Group rates', message: 'Do you have group rates?', status: 'NEW', response: null, respondedAt: null, createdAt: '2026-12-16T02:00:00.000Z' },
      { id: 5, name: 'Ben Reyes', email: 'ben@example.com', subject: 'Pick-up', message: 'Can you pick us up?', status: 'RESOLVED', response: 'Yes we can.', respondedAt: '2026-12-16T05:00:00.000Z', createdAt: '2026-12-16T01:00:00.000Z' },
    ]
    mockGet(api, { '/admin/inquiries': { data: rows, meta: { page: 1, totalPages: 1, statusCounts: { NEW: 1, RESOLVED: 1 } } }, '/admin/staff': { data: [] } })
    renderAt('/admin/inquiries', <Route path="/admin/inquiries" element={<InquiriesPage />} />, { auth: fakeAuth(staffUser) })
    const list = await screen.findByRole('region', { name: 'Conversations' })
    const ana = await within(list).findByRole('link', { name: /Ana Cruz/ })
    expect(ana).toHaveAttribute('href', '/admin/inquiries/4')
    expect(within(list).getByRole('link', { name: /Ben Reyes/ })).toHaveTextContent('You: Yes we can.')
    expect(screen.getByText('Choose a conversation')).toBeInTheDocument()
    await user.click(within(list).getByRole('button', { name: /^New/ }))
    expect(location()).toBe('/admin/inquiries?status=NEW')
  })
})

describe('ReportsPage', () => {
  beforeEach(() => vi.clearAllMocks())
  const report = { title: 'Revenue report', subtitle: 'Based on manually recorded payments', columns: [{ key: 'month', label: 'Month' }, { key: 'paymentCount', label: 'No. of payments', type: 'int' }, { key: 'net', label: 'Net revenue', type: 'money' }], rows: [{ month: '2026-12', paymentCount: 3, net: '7500.00' }], totals: { month: 'TOTAL', paymentCount: 3, net: '7500.00' } }

  it('previews a report with totals and reports download errors', async () => {
    const user = userEvent.setup()
    mockGet(api, { '/admin/reports/bookings': { data: { ...report, title: 'Booking report', rows: [] } }, '/admin/reports/revenue': { data: report }, '/admin/tours': { data: [] } })
    renderAt('/admin/reports', <Route path="/admin/reports" element={<ReportsPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByRole('heading', { name: 'Booking report' })).toBeInTheDocument()
    expect(screen.getByText('Nothing to show for this period.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Revenue/ }))
    expect(await screen.findByRole('heading', { name: 'Revenue report' })).toBeInTheDocument()
    expect(screen.getByText('TOTAL')).toBeInTheDocument()
    expect(screen.getAllByText('₱7,500')).toHaveLength(2)
    expect(location()).toBe('/admin/reports?type=revenue')

    api.get.mockRejectedValueOnce(Object.assign(new Error('Request failed'), { response: { data: new Blob([JSON.stringify({ message: '"From" date must be before "to" date' })]) } }))
    await user.click(screen.getByRole('button', { name: 'Download Revenue as PDF' }))
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/admin/reports/revenue', { params: { from: undefined, to: undefined, format: 'pdf' }, responseType: 'blob', timeout: 60000 }))
  })

  it('refuses a "from" date after the "to" date without calling the API', async () => {
    mockGet(api, { '/admin/tours': { data: [] } })
    renderAt('/admin/reports?type=revenue&from=2026-12-01&to=2026-11-01', <Route path="/admin/reports" element={<ReportsPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByRole('alert')).toHaveTextContent('must be on or before')
    expect(api.get).not.toHaveBeenCalledWith('/admin/reports/revenue', expect.anything())
  })
})

describe('NotificationBell', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the unread count, lists notifications and opens the linked page', async () => {
    const user = userEvent.setup()
    const items = [
      { id: 1, type: 'BOOKING', title: 'New reservation', message: 'OIP-261216-AB12CD: Underground River Tour', link: '/admin/reservations/10', readAt: null, createdAt: new Date().toISOString() },
      { id: 2, type: 'INQUIRY', title: 'New inquiry', message: 'Ana: Group rates', link: '//evil.example', readAt: null, createdAt: new Date().toISOString() },
    ]
    mockGet(api, { '/notifications': { data: items, meta: { unread: 2 } } })
    api.patch.mockResolvedValue({ data: { success: true } })
    renderAt('/admin', <Route path="/admin/*" element={<NotificationBell />} />, { auth: fakeAuth(staffUser) })
    const bell = await screen.findByRole('button', { name: 'Notifications, 2 unread' })
    await user.click(bell)
    await user.click(await screen.findByRole('button', { name: /New reservation/ }))
    expect(api.patch).toHaveBeenCalledWith('/notifications/1/read')
    expect(location()).toBe('/admin/reservations/10')
    expect(screen.getByRole('button', { name: 'Notifications, 1 unread' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Notifications/ }))
    await user.click(await screen.findByRole('button', { name: /New inquiry/ }))
    expect(location()).toBe('/admin/reservations/10') // off-site links are not followed
  })
})

describe('Reservation follow-ups (staff)', () => {
  beforeEach(() => vi.clearAllMocks())
  const open = (b) => {
    mockGet(api, { '/admin/bookings/10': { data: b } })
    return renderAt('/admin/reservations/10', <Route path="/admin/reservations/:id" element={<ReservationDetailPage />} />, { auth: fakeAuth(adminUser) })
  }
  const claim = { reference: 'WISE-778', amount: '2000.00', note: 'Paid from Germany', claimedAt: '2026-12-19T03:00:00.000Z' }

  it('"says they paid": Record this payment opens the dialog filled in from the customer note', async () => {
    const user = userEvent.setup()
    open(booking({ status: 'CONFIRMED', paymentClaim: claim }))
    expect(await screen.findByText('The customer says they paid')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Record this payment' }))
    const dialog = await screen.findByRole('dialog', { name: /Record payment/ })
    expect(within(dialog).getByLabelText(/Amount/)).toHaveValue('2000.00')
    expect(within(dialog).getByLabelText(/Transaction/)).toHaveValue('WISE-778')
  })

  it('shows the customer\'s payment screenshot, loaded with the staff session, full size on click', async () => {
    const user = userEvent.setup()
    URL.createObjectURL = vi.fn(() => 'blob:proof')
    URL.revokeObjectURL = vi.fn()
    const b = booking({ status: 'CONFIRMED', paymentClaim: { ...claim, reference: null, hasProof: true } })
    const image = new Blob(['png'], { type: 'image/png' })
    api.get.mockImplementation(async (path, config) => {
      if (path === '/admin/bookings/10') return { data: { success: true, data: b } }
      if (path === '/admin/bookings/10/payment-proof') {
        expect(config).toMatchObject({ responseType: 'blob' })
        return { data: image }
      }
      throw apiError(404, `No mock for ${path}`)
    })
    renderAt('/admin/reservations/10', <Route path="/admin/reservations/:id" element={<ReservationDetailPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByText('No reference given', { exact: false })).toBeInTheDocument()
    const thumb = await screen.findByRole('button', { name: 'See the payment screenshot full size' })
    expect(URL.createObjectURL).toHaveBeenCalledWith(image)
    expect(within(thumb).getByRole('img')).toHaveAttribute('src', 'blob:proof')
    await user.click(thumb)
    const dialog = await screen.findByRole('dialog', { name: /Payment screenshot/ })
    expect(within(dialog).getByRole('link', { name: /Download/ })).toHaveAttribute('href', 'blob:proof')
  })

  it('says so when the screenshot cannot be loaded', async () => {
    const b = booking({ status: 'CONFIRMED', paymentClaim: { ...claim, hasProof: true } })
    api.get.mockImplementation(async (path) => {
      if (path === '/admin/bookings/10') return { data: { success: true, data: b } }
      throw apiError(404, 'The screenshot is no longer available')
    })
    renderAt('/admin/reservations/10', <Route path="/admin/reservations/:id" element={<ReservationDetailPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByText(/The screenshot could not be loaded/)).toBeInTheDocument()
  })

  it('"Not received" clears the note', async () => {
    const user = userEvent.setup()
    const b = booking({ status: 'CONFIRMED', paymentClaim: claim })
    api.post.mockResolvedValue({ data: { success: true, message: 'Payment note cleared', data: { ...b, paymentClaim: null } } })
    open(b)
    await user.click(await screen.findByRole('button', { name: 'Not received' }))
    expect(api.post).toHaveBeenCalledWith('/admin/bookings/10/payment-claim/dismiss')
    await waitFor(() => expect(screen.queryByText('The customer says they paid')).not.toBeInTheDocument())
  })

  it('decides a cancellation request with a note to the customer', async () => {
    const user = userEvent.setup()
    const b = booking({ status: 'CONFIRMED', cancelRequest: { requestedAt: '2026-12-19T03:00:00.000Z', reason: 'Flight moved' } })
    api.post.mockResolvedValue({ data: { success: true, message: 'Request declined', data: { ...b, cancelRequest: null } } })
    open(b)
    expect(await screen.findByText('“Flight moved”')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Decline' }))
    const dialog = await screen.findByRole('dialog', { name: /Decline the request/ })
    await user.type(within(dialog).getByLabelText(/Note to the customer/), 'Too close to the tour')
    await user.click(within(dialog).getByRole('button', { name: 'Decline request' }))
    expect(api.post).toHaveBeenCalledWith('/admin/bookings/10/cancel-request', { approve: false, remarks: 'Too close to the tour' })
    await waitFor(() => expect(screen.queryByText('The customer asks to cancel')).not.toBeInTheDocument())
  })

  it('sets a pick-up time; there is no partner-agency transfer panel', async () => {
    const user = userEvent.setup()
    const b = booking({ status: 'CONFIRMED', numTravelers: 3, pickupTime: null })
    open(b)
    await user.click(await screen.findByRole('button', { name: 'Set' }))
    api.patch.mockResolvedValueOnce({ data: { success: true, data: { ...b, pickupTime: '06:45' } } })
    await user.type(screen.getByLabelText(/Pick-up time/), '06:45')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(api.patch).toHaveBeenCalledWith('/admin/bookings/10/pickup-time', { pickupTime: '06:45' })
    expect(await screen.findByText('6:45 AM')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Transfer travelers/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Partner agency')).not.toBeInTheDocument()
  })
})
