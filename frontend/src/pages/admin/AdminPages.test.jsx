import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { apiError, mockGet } from '../../test/mockApi'
import { adminUser, staffUser, trackedBooking, tourDetail } from '../../test/fixtures'
import { RequireAuth } from '../../components/auth/RouteGuards'
import AdminLayout from '../../components/admin/AdminLayout'
import ReservationDetailPage from './ReservationDetailPage'
import ReservationsPage from './ReservationsPage'
import SchedulesPage from './SchedulesPage'
import TourEditorPage from './TourEditorPage'
import SettingsPage from './SettingsPage'
import OverviewPage from './OverviewPage'
import { addDaysYmd, todayYmd } from '../../lib/dates'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())
// jsdom cannot draw pictures: the QR cropper's image work is replaced (lib/qrCrop is checked in the browser).
vi.mock('../../lib/qrCrop', () => ({
  loadImage: vi.fn(async (src) => ({ src, naturalWidth: 400, naturalHeight: 800 })),
  findQr: vi.fn(async () => ({ x: 60, y: 300, s: 280 })),
  defaultBox: vi.fn(() => ({ x: 0, y: 0, s: 280 })),
  clampBox: vi.fn((b) => b),
  renderCrop: vi.fn(() => ({})),
  scans: vi.fn(async () => true),
  toPngFile: vi.fn(async () => new File(['png'], 'qr-cropped.png', { type: 'image/png' })),
}))

const inDays = (n) => addDaysYmd(todayYmd(), n)
const location = () => screen.getByTestId('location').textContent

describe('Admin layout and roles', () => {
  const layout = (user, url = '/admin') =>
    renderAt(
      url,
      <Route path="/admin" element={<RequireAuth roles={['ADMIN', 'STAFF']}><AdminLayout /></RequireAuth>}>
        <Route index element={<p>Overview body</p>} />
        <Route path="settings" element={<RequireAuth roles={['ADMIN']}><p>Settings body</p></RequireAuth>} />
      </Route>,
      { auth: fakeAuth(user) },
    )

  it('staff do not see admin-only areas', () => {
    layout(staffUser)
    const nav = screen.getAllByRole('navigation', { name: 'Admin' })[0]
    expect(within(nav).getByRole('link', { name: /Reservations/ })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Staff accounts/ })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Website settings/ })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Reports/ })).not.toBeInTheDocument()
  })

  it('staff opening an admin-only page go back to the overview', () => {
    layout(staffUser, '/admin/settings')
    expect(screen.queryByText('Settings body')).not.toBeInTheDocument()
    expect(location()).toBe('/admin')
    expect(screen.getByText('Overview body')).toBeInTheDocument()
  })

  it('admins see everything', () => {
    layout(adminUser, '/admin/settings')
    expect(screen.getByText('Settings body')).toBeInTheDocument()
    const nav = screen.getAllByRole('navigation', { name: 'Admin' })[0]
    expect(within(nav).getByRole('link', { name: /Staff accounts/ })).toBeInTheDocument()
  })

  it('logged-out visitors go to the staff login', () => {
    layout(null)
    expect(location()).toBe('/admin/login?next=%2Fadmin')
  })
})

describe('ReservationDetailPage', () => {
  const adminBooking = (o = {}) => ({ ...trackedBooking({ travelDate: inDays(10), ...o }), adminNotes: null, statusHistory: [{ fromStatus: null, toStatus: 'PENDING', remarks: null, createdAt: '2026-12-16T02:00:00.000Z', changedBy: null }] })
  const open = (booking) => {
    mockGet(api, { '/admin/bookings/10': { data: booking } })
    return renderAt('/admin/reservations/10', <Route path="/admin/reservations/:id" element={<ReservationDetailPage />} />, { auth: fakeAuth(adminUser) })
  }
  beforeEach(() => vi.clearAllMocks())

  it('History says a reservation completed by the system was completed automatically', async () => {
    open({
      ...adminBooking({ status: 'COMPLETED', travelDate: inDays(-1) }),
      statusHistory: [
        { fromStatus: null, toStatus: 'PENDING', remarks: null, createdAt: '2026-12-16T02:00:00.000Z', changedBy: null },
        { fromStatus: 'CONFIRMED', toStatus: 'COMPLETED', remarks: 'Marked completed automatically after the tour', createdAt: '2026-12-21T02:00:00.000Z', changedBy: null },
      ],
    })
    const history = (await screen.findByRole('heading', { name: 'History' })).closest('section')
    expect(history).toHaveTextContent('automatically')
    expect(history).not.toHaveTextContent('by the traveler')
  })

  it('a new request: accept asks for the 50% deposit; confirm waits for it', async () => {
    const user = userEvent.setup()
    api.patch.mockResolvedValue({ data: { success: true, data: adminBooking({ acceptedAt: '2026-12-18T03:00:00.000Z' }), message: 'Reservation accepted: the customer was asked for the 50% deposit' } })
    open(adminBooking())
    await screen.findByText('BKG-261216-AB12CD')
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
    expect(screen.getByTestId('deposit-hint')).toHaveTextContent('Needs a 50% deposit: ₱2,500 more before it can be confirmed.')
    await user.click(screen.getByRole('button', { name: 'Accept' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Accept' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/admin/bookings/10/status', { status: 'ACCEPTED' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText('Accepted: deposit due')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument()
    expect(screen.getByTestId('deposit-hint')).toHaveTextContent('Waiting for the 50% deposit')
  })

  it('offers confirm / reject / cancel once the deposit is in, and confirms it', async () => {
    const user = userEvent.setup()
    const paid = { acceptedAt: '2026-12-18T03:00:00.000Z', amountPaid: '2500.00', balance: '2500.00', depositDue: '0.00', paymentStatus: 'PARTIALLY_PAID' }
    api.patch.mockResolvedValue({ data: { success: true, data: adminBooking({ ...paid, status: 'CONFIRMED' }), message: 'Reservation confirmed' } })
    open(adminBooking(paid))
    await screen.findByText('BKG-261216-AB12CD')
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel reservation' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark completed' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/admin/bookings/10/status', { status: 'CONFIRMED' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getAllByText('Confirmed').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument()
  })

  it('needs a reason to reject', async () => {
    const user = userEvent.setup()
    open(adminBooking())
    await user.click(await screen.findByRole('button', { name: 'Reject' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }))
    expect(await within(dialog).findByText('Please give a reason')).toBeInTheDocument()
    expect(api.patch).not.toHaveBeenCalled()
  })

  it('only allows completing on or after the travel date', async () => {
    open(adminBooking({ status: 'CONFIRMED' }))
    await screen.findByText('BKG-261216-AB12CD')
    expect(screen.queryByRole('button', { name: 'Mark completed' })).not.toBeInTheDocument()
    expect(screen.getByText(/Can be marked completed from/)).toBeInTheDocument()
  })

  it('shows travelers and the print link', async () => {
    open(adminBooking())
    expect(await screen.findByText('Juan Santos')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Print slip/ })).toHaveAttribute('href', '/api/admin/bookings/10/print')
  })
})

describe('SchedulesPage', () => {
  const sched = { id: 5, tourPackageId: 1, departureDate: inDays(-1), departureTime: '07:00', reservedSlots: 3, priceOverride: null, status: 'OPEN', notes: null, bookingCount: 1, tourPackage: { id: 1, title: 'Underground River Tour' } }
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, { '/admin/tours': { data: [{ id: 1, title: 'Underground River Tour' }] }, '/admin/schedules': { data: [sched], meta: { page: 1, totalPages: 1, total: 1 } } })
  })
  const open = (url = '/admin/schedules') => renderAt(url, <Route path="/admin/schedules" element={<SchedulesPage />} />, { auth: fakeAuth(adminUser) })

  it('opens on the departure list; the availability calendar is a tab', async () => {
    open('/admin/schedules')
    expect(await screen.findByRole('tab', { name: /Departure list/, selected: true })).toBeInTheDocument()
  })

  it('shows the availability calendar on its tab, without loading the list', async () => {
    open('/admin/schedules?view=calendar')
    expect(await screen.findByRole('tab', { name: /Calendar/, selected: true })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Next month' })).toBeInTheDocument()
    expect(api.get).not.toHaveBeenCalledWith('/admin/schedules', expect.anything())
  })

  it('lists upcoming departures (only staff-added ones or those with reservations), with no seat counts', async () => {
    open()
    expect(await screen.findByRole('link', { name: '3 booked' })).toHaveAttribute('href', '/admin/reservations?scheduleId=5')
    expect(screen.queryByText(/left|Full|Seats|capacity/i)).not.toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/admin/schedules', { params: { limit: 31, upcoming: true } })
  })

  it('adds a departure', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ data: { success: true, data: {} } })
    open()
    await user.click(await screen.findByRole('button', { name: /Add departure/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByLabelText(/Seats/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(api.post.mock.calls[0]).toEqual(['/admin/schedules', { tourPackageId: 1, departureDate: inDays(1), departureTime: '07:00', priceOverride: null, notes: null }])
  })

  it('editing does not resend an unchanged (past) date', async () => {
    const user = userEvent.setup()
    api.patch.mockResolvedValue({ data: { success: true, data: {} } })
    open()
    await user.click(await screen.findByRole('button', { name: /Actions for/ }))
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalled())
    const [path, body] = api.patch.mock.calls[0]
    expect(path).toBe('/admin/schedules/5')
    expect(body).not.toHaveProperty('departureDate')
    expect(body).toMatchObject({ status: 'OPEN' })
    expect(body).not.toHaveProperty('maxCapacity')
  })
})

describe('TourEditorPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, { '/admin/destinations': { data: [{ id: 1, name: 'Puerto Princesa' }] }, '/admin/categories': { data: [{ id: 1, name: 'Day tours' }] }, '/admin/tours/1': { data: { ...tourDetail, destinationId: 1, categoryId: 1, minTravelers: 1, status: 'ACTIVE', bookingCount: 2, scheduleCount: 3 } } })
  })

  it('creates a tour, turning one-per-line lists into arrays', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ data: { success: true, data: { id: 9 } } })
    renderAt('/admin/tours/new', <><Route path="/admin/tours/new" element={<TourEditorPage />} /><Route path="/admin/tours/:id" element={<p>Editor 9</p>} /></>, { auth: fakeAuth(adminUser) })
    await user.type(await screen.findByLabelText('Title', { selector: '#t-title' }), 'Honda Bay Island Hopping')
    await user.selectOptions(screen.getByLabelText('Destination', { selector: 'select' }), '1')
    await user.selectOptions(screen.getByLabelText('Category', { selector: 'select' }), '1')
    await user.type(screen.getByLabelText('Price per person (₱)'), '1800')
    await user.type(screen.getByLabelText(/Inclusions/), 'Lunch\n\n  Boat  \nGuide')
    // A day tour (1 day): the itinerary is the plan for the day, each stop with its time.
    expect(screen.queryByRole('button', { name: /Add day/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Add a stop/ }))
    await user.type(screen.getByLabelText('What happens', { selector: '#it-0-title' }), 'Island hopping')
    await user.click(screen.getByRole('button', { name: /Add a stop/ }))
    await user.type(screen.getByLabelText('What happens', { selector: '#it-1-title' }), 'Hotel pick-up')
    await user.click(screen.getByRole('button', { name: /Add a stop/ }))
    await user.type(screen.getByLabelText('What happens', { selector: '#it-2-title' }), 'Back at the hotel')
    await user.type(screen.getByLabelText('Time', { selector: '#it-0-time' }), '09:00')
    await user.type(screen.getByLabelText('Time', { selector: '#it-1-time' }), '07:30')
    await user.click(screen.getByRole('button', { name: 'Create tour' }))
    await waitFor(() => expect(location()).toBe('/admin/tours'))
    const body = api.post.mock.calls[0][1]
    expect(body).toMatchObject({ title: 'Honda Bay Island Hopping', destinationId: 1, categoryId: 1, price: '1800', inclusions: ['Lunch', 'Boat', 'Guide'], exclusions: [], status: 'INACTIVE' })
    // Saved in time order; a stop without a time goes last.
    expect(body.itinerary).toEqual([
      { dayNumber: 1, time: '07:30', title: 'Hotel pick-up', description: null, meals: null, accommodation: null },
      { dayNumber: 2, time: '09:00', title: 'Island hopping', description: null, meals: null, accommodation: null },
      { dayNumber: 3, time: null, title: 'Back at the hotel', description: null, meals: null, accommodation: null },
    ])
  })

  it('plans a tour longer than one day day by day, without times', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ data: { success: true, data: { id: 9 } } })
    renderAt('/admin/tours/new', <><Route path="/admin/tours/new" element={<TourEditorPage />} /><Route path="/admin/tours/:id" element={<p>Editor 9</p>} /></>, { auth: fakeAuth(adminUser) })
    await user.type(await screen.findByLabelText('Title', { selector: '#t-title' }), 'Coron and El Nido')
    await user.selectOptions(screen.getByLabelText('Destination', { selector: 'select' }), '1')
    await user.selectOptions(screen.getByLabelText('Category', { selector: 'select' }), '1')
    await user.type(screen.getByLabelText('Price per person (₱)'), '9000')
    await user.clear(screen.getByLabelText('Days'))
    await user.type(screen.getByLabelText('Days'), '3')
    await user.click(screen.getByRole('button', { name: /Add day/ }))
    expect(screen.queryByLabelText('Time', { selector: '#it-0-time' })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Title', { selector: '#it-0-title' }), 'Arrival')
    await user.type(screen.getByLabelText(/Accommodation/, { selector: '#it-0-acc' }), 'Beach resort')
    await user.click(screen.getByRole('button', { name: 'Create tour' }))
    await waitFor(() => expect(location()).toBe('/admin/tours'))
    expect(api.post.mock.calls[0][1].itinerary).toEqual([{ dayNumber: 1, time: null, title: 'Arrival', description: null, meals: null, accommodation: 'Beach resort' }])
  })

  it('uploads photos picked before the tour existed, then closes the form', async () => {
    const user = userEvent.setup()
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
    api.post.mockImplementation(async (url) => ({ data: { success: true, data: url === '/admin/tours' ? { id: 9 } : { coverImageUrl: 'x' } } }))
    renderAt('/admin/tours/new', <Route path="/admin/tours/new" element={<TourEditorPage />} />, { auth: fakeAuth(adminUser) })
    await user.type(await screen.findByLabelText('Title', { selector: '#t-title' }), 'Honda Bay')
    await user.selectOptions(screen.getByLabelText('Destination', { selector: 'select' }), '1')
    await user.selectOptions(screen.getByLabelText('Category', { selector: 'select' }), '1')
    await user.type(screen.getByLabelText('Price per person (₱)'), '1800')
    await user.upload(screen.getByLabelText('Choose a cover photo', { selector: 'input' }), new File(['img'], 'cover.png', { type: 'image/png' }))
    await user.upload(screen.getByLabelText('Choose photos to add', { selector: 'input' }), [new File(['a'], 'a.png', { type: 'image/png' }), new File(['b'], 'b.jpg', { type: 'image/jpeg' })])
    expect(screen.getByText('More photos (2)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create tour' }))
    await waitFor(() => expect(location()).toBe('/admin/tours'))
    expect(api.post.mock.calls.map((c) => c[0])).toEqual(['/admin/tours', '/admin/tours/9/cover', '/admin/tours/9/images'])
    expect(api.post.mock.calls[2][1].getAll('images')).toHaveLength(2)
  })

  it('saving changes closes the editor', async () => {
    const user = userEvent.setup()
    api.patch.mockResolvedValue({ data: { success: true, data: { id: 1 } } })
    renderAt('/admin/tours/1', <Route path="/admin/tours/:id" element={<TourEditorPage />} />, { auth: fakeAuth(adminUser) })
    await user.type(await screen.findByLabelText('Title', { selector: '#t-title' }), '!')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(location()).toBe('/admin/tours'))
  })

  it('vehicles for private groups: saved ones keep their id, new ones are added', async () => {
    const user = userEvent.setup()
    const vehicles = [{ id: 'sedan1', name: 'Sedan (up to 3)', price: '3500.00' }]
    mockGet(api, { '/admin/destinations': { data: [{ id: 1, name: 'Puerto Princesa' }] }, '/admin/categories': { data: [{ id: 1, name: 'Day tours' }] }, '/admin/tours/1': { data: { ...tourDetail, offersPrivate: true, privatePrice: '3500.00', privateVehicles: vehicles, destinationId: 1, categoryId: 1, minTravelers: 1, status: 'ACTIVE', bookingCount: 0, scheduleCount: 0 } } })
    api.patch.mockResolvedValue({ data: { success: true, data: { id: 1 } } })
    renderAt('/admin/tours/1', <Route path="/admin/tours/:id" element={<TourEditorPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByLabelText('Vehicle 1 name')).toHaveValue('Sedan (up to 3)')
    expect(screen.queryByLabelText(/Private price per person/)).not.toBeInTheDocument() // the vehicles have the prices
    await user.click(screen.getByRole('button', { name: 'Add vehicle' }))
    await user.type(screen.getByLabelText('Vehicle 2 name'), 'Van')
    await user.type(screen.getByLabelText('Vehicle 2 price for the whole vehicle'), '6000')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalled())
    expect(api.patch.mock.calls[0][1]).toMatchObject({ offersPrivate: true, privatePrice: '3500.00', privateVehicles: [{ id: 'sedan1', name: 'Sedan (up to 3)', price: '3500.00' }, { name: 'Van', price: '6000' }] })
  }, 15000)

  it('a booked tour cannot be deleted, only archived', async () => {
    renderAt('/admin/tours/1', <Route path="/admin/tours/:id" element={<TourEditorPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByText(/can be archived but not deleted/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Delete tour/ })).not.toBeInTheDocument()
  })

  it('shows server validation next to the field', async () => {
    const user = userEvent.setup()
    api.patch.mockRejectedValue(apiError(422, 'Please check the highlighted fields', [{ field: 'minTravelers', message: 'Must be ≤ max travelers per booking' }]))
    renderAt('/admin/tours/1', <Route path="/admin/tours/:id" element={<TourEditorPage />} />, { auth: fakeAuth(adminUser) })
    const title = await screen.findByLabelText('Title', { selector: '#t-title' })
    await user.type(title, '!')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Must be ≤ max travelers per booking')).toBeInTheDocument()
  })
})

describe('SettingsPage', () => {
  it('saves payment account details', async () => {
    const user = userEvent.setup()
    vi.clearAllMocks()
    mockGet(api, { '/admin/settings': { data: { payment_instructions: { value: { intro: 'Pay us directly.', options: [{ method: 'GCASH', label: 'GCash', accountName: null, accountNumber: null }] }, updatedAt: null } } } })
    api.put.mockImplementation(async (_p, body) => ({ data: { success: true, data: body } }))
    renderAt('/admin/settings?tab=payment_instructions', <Route path="/admin/settings" element={<SettingsPage />} />, { auth: fakeAuth(adminUser) })
    await user.type(await screen.findByLabelText(/^Account name/), 'Travel and Tours')
    await user.type(screen.getByLabelText(/^Mobile number/), '0917 000 0000')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.put).toHaveBeenCalled())
    expect(api.put.mock.calls[0]).toEqual(['/admin/settings/payment_instructions', { intro: 'Pay us directly.', options: [{ method: 'GCASH', label: 'GCash', details: null, logoUrl: null, bankName: null, accountName: 'Travel and Tours', accountNumber: '0917 000 0000', qrUrl: null }] }])
  })

  it('uploads a GCash QR code and saves it with the payment option', async () => {
    const user = userEvent.setup()
    vi.clearAllMocks()
    mockGet(api, { '/admin/settings': { data: { payment_instructions: { value: { intro: null, options: [{ method: 'GCASH', label: 'GCash', accountName: 'Juan', accountNumber: '0917 000 0000' }, { method: 'CASH', label: 'Cash' }] }, updatedAt: null } } } })
    api.post.mockResolvedValue({ data: { success: true, data: { url: 'https://res.cloudinary.com/demo/image/upload/v1/site/qr.png', publicId: 'site/qr' } } })
    api.put.mockImplementation(async (_p, body) => ({ data: { success: true, data: body } }))
    renderAt('/admin/settings?tab=payment_instructions', <Route path="/admin/settings" element={<SettingsPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByText(/GCash QR code/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Choose Cash QR code image')).not.toBeInTheDocument() // cash has no QR code
    URL.createObjectURL = vi.fn(() => 'blob:qr')
    URL.revokeObjectURL = vi.fn()
    await user.upload(screen.getByLabelText('Choose GCash QR code image'), new File(['qr'], 'qr.png', { type: 'image/png' }))
    // The screenshot is cropped to just the code first, and checked to still scan.
    const crop = await screen.findByRole('dialog', { name: 'Crop the GCash QR code' })
    expect(await within(crop).findByText(/We found the QR code/)).toBeInTheDocument()
    expect(await within(crop).findByText('Scans correctly')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
    await user.click(within(crop).getByRole('button', { name: 'Use this crop' }))
    expect(await screen.findByRole('img', { name: 'GCash QR code preview' })).toBeInTheDocument()
    const [path, form] = api.post.mock.calls[0]
    expect(path).toBe('/admin/uploads')
    expect(form.get('image').name).toBe('qr-cropped.png')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:qr')
    expect(screen.getByRole('button', { name: /Crop/ })).toBeInTheDocument() // re-crop later
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.put).toHaveBeenCalled())
    expect(api.put.mock.calls[0][1].options).toEqual([
      { method: 'GCASH', label: 'GCash', details: null, logoUrl: null, bankName: null, accountName: 'Juan', accountNumber: '0917 000 0000', qrUrl: 'https://res.cloudinary.com/demo/image/upload/v1/site/qr.png' },
      { method: 'CASH', label: 'Cash', details: null, logoUrl: null },
    ])
  })

  it('uploads a logo for any payment option, cash included', async () => {
    const user = userEvent.setup()
    vi.clearAllMocks()
    mockGet(api, { '/admin/settings': { data: { payment_instructions: { value: { intro: null, options: [{ method: 'CASH', label: 'Cash' }] }, updatedAt: null } } } })
    api.post.mockResolvedValue({ data: { success: true, data: { url: 'https://res.cloudinary.com/demo/image/upload/v1/site/cash-logo.png', publicId: 'site/cash-logo' } } })
    api.put.mockImplementation(async (_p, body) => ({ data: { success: true, data: body } }))
    renderAt('/admin/settings?tab=payment_instructions', <Route path="/admin/settings" element={<SettingsPage />} />, { auth: fakeAuth(adminUser) })
    await user.upload(await screen.findByLabelText('Choose Cash logo image'), new File(['logo'], 'logo.png', { type: 'image/png' }))
    expect(await screen.findByRole('img', { name: 'Cash logo preview' })).toBeInTheDocument()
    expect(api.post.mock.calls[0][0]).toBe('/admin/uploads')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.put).toHaveBeenCalled())
    expect(api.put.mock.calls[0][1].options).toEqual([{ method: 'CASH', label: 'Cash', details: null, logoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/site/cash-logo.png' }])
  })

  it('refuses a QR file that is not an image', async () => {
    const user = userEvent.setup({ applyAccept: false })
    vi.clearAllMocks()
    mockGet(api, { '/admin/settings': { data: { payment_instructions: { value: { intro: null, options: [{ method: 'GCASH', label: 'GCash' }] }, updatedAt: null } } } })
    renderAt('/admin/settings?tab=payment_instructions', <Route path="/admin/settings" element={<SettingsPage />} />, { auth: fakeAuth(adminUser) })
    await user.upload(await screen.findByLabelText('Choose GCash QR code image'), new File(['x'], 'qr.pdf', { type: 'application/pdf' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('only JPG, PNG or WebP')
    expect(api.post).not.toHaveBeenCalled()
  })

  it('saves a Wise payment link and refuses anything else', async () => {
    const user = userEvent.setup()
    vi.clearAllMocks()
    mockGet(api, { '/admin/settings': { data: { payment_instructions: { value: { intro: null, options: [{ method: 'WISE', label: 'Wise' }] }, updatedAt: null } } } })
    api.put.mockImplementation(async (_p, body) => ({ data: { success: true, data: body } }))
    renderAt('/admin/settings?tab=payment_instructions', <Route path="/admin/settings" element={<SettingsPage />} />, { auth: fakeAuth(adminUser) })
    const link = await screen.findByLabelText(/^Wise payment link/)
    expect(screen.queryByLabelText(/^Account name/)).not.toBeInTheDocument()
    await user.type(link, 'https://evil.example.com/pay')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Use the link Wise gives you, starting with https://wise.com/pay/')).toBeInTheDocument()
    expect(api.put).not.toHaveBeenCalled()
    await user.clear(link)
    await user.type(link, 'https://wise.com/pay/business/youragency')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.put).toHaveBeenCalled())
    expect(api.put.mock.calls[0][1].options).toEqual([{ method: 'WISE', label: 'Wise', details: null, logoUrl: null, paymentLink: 'https://wise.com/pay/business/youragency', prefillAmount: true }])
  })
})

describe('Reservations list quick actions', () => {
  beforeEach(() => vi.clearAllMocks())

  it('confirms a pending reservation from the list and marks customer requests', async () => {
    const user = userEvent.setup()
    const soon = addDaysYmd(todayYmd(), 5)
    const pending = { ...trackedBooking({ id: 10, status: 'PENDING', travelDate: soon }), paymentClaim: { reference: 'W1', amount: null, note: null, claimedAt: '2026-12-19T03:00:00.000Z' } }
    const confirmed = { ...trackedBooking({ id: 11, referenceNo: 'BKG-261216-ZZ99ZZ', status: 'CONFIRMED', travelDate: soon }), cancelRequest: { requestedAt: '2026-12-19T03:00:00.000Z', reason: null } }
    let calls = 0
    mockGet(api, {
      '/admin/tours': { data: [] },
      '/admin/bookings': () => {
        calls += 1
        return { data: [pending, confirmed], meta: { page: 1, totalPages: 1, total: 2 } }
      },
    })
    api.patch.mockResolvedValue({ data: { success: true, message: 'Reservation confirmed', data: { ...pending, status: 'CONFIRMED' } } })
    renderAt('/admin/reservations', <Route path="/admin/reservations" element={<ReservationsPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByText('Says paid', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('Asks to cancel', { selector: 'span' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: `Confirm ${confirmed.referenceNo}` })).not.toBeInTheDocument()
    const before = calls
    await user.click(screen.getByRole('button', { name: `Confirm ${pending.referenceNo}` }))
    expect(api.patch).toHaveBeenCalledWith(`/admin/bookings/10/status`, { status: 'CONFIRMED' })
    await waitFor(() => expect(calls).toBeGreaterThan(before))
  })

  it('rejecting asks for a reason first', async () => {
    const user = userEvent.setup()
    const pending = trackedBooking({ id: 10, status: 'PENDING', travelDate: addDaysYmd(todayYmd(), 5) })
    mockGet(api, { '/admin/tours': { data: [] }, '/admin/bookings': { data: [pending], meta: { page: 1, totalPages: 1, total: 1 } } })
    api.patch.mockResolvedValue({ data: { success: true, data: {} } })
    renderAt('/admin/reservations', <Route path="/admin/reservations" element={<ReservationsPage />} />, { auth: fakeAuth(adminUser) })
    await user.click(await screen.findByRole('button', { name: `Reject ${pending.referenceNo}` }))
    const dialog = await screen.findByRole('dialog', { name: /Reject/ })
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }))
    expect(await within(dialog).findByText('Please give a reason')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/Reason/), 'Weather warning')
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }))
    expect(api.patch).toHaveBeenCalledWith('/admin/bookings/10/status', { status: 'REJECTED', remarks: 'Weather warning' })
  })
})

describe('OverviewPage', () => {
  const stats = {
    today: inDays(0),
    reservations: { pending: 3, confirmed: 5, total: 12 },
    revenue: { thisMonth: '5000.00', total: '20000.00', outstanding: '7500.00', note: 'Payments recorded by staff.' },
    customers: 9,
    tourPackages: { active: 4 },
    destinations: { active: 2 },
    attention: { pendingReservations: 3, newInquiries: 0, pendingReviews: 0 },
    monthly: [],
    recentBookings: [],
    upcomingDepartures: [],
    popularPackages: [],
  }

  it('greets in a slim strip with the day\'s summary and shortcuts', async () => {
    vi.clearAllMocks()
    mockGet(api, { '/admin/stats': { data: stats } })
    renderAt('/admin', <Route path="/admin" element={<OverviewPage />} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByRole('heading', { name: /Good day/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Good day/ }).nextElementSibling).toHaveTextContent(/3 reservations waiting for confirmation/)
    expect(screen.getByRole('link', { name: /Review reservations \(3\)/ })).toHaveAttribute('href', '/admin/reservations?status=PENDING')
    expect(screen.getByRole('link', { name: /Add a tour/ })).toHaveAttribute('href', '/admin/tours/new')
  })
})
