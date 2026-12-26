import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../../lib/api'
import TrackReservationPage from './TrackReservationPage'
import FindReservationPage from './FindReservationPage'
import { renderAt, LocationProbe } from '../../test/renderWithRouter'
import { apiError } from '../../test/mockApi'
import { settings, trackedBooking } from '../../test/fixtures'
import { SettingsContext } from '../../context/settings'
import { getToken, saveToken } from '../../lib/trackingToken'
import { addDaysYmd, todayYmd } from '../../lib/dates'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const REF = 'OIP-261216-AB12CD'
const TOKEN = 'a'.repeat(43)
const routes = (
  <>
    <Route path="/bookings/track" element={<FindReservationPage />} />
    <Route path="/bookings/track/:referenceNo" element={<TrackReservationPage />} />
  </>
)
const location = () => screen.getByTestId('location').textContent
const inDays = (n) => addDaysYmd(todayYmd(), n)
const respond = (booking) => api.get.mockResolvedValue({ data: { success: true, data: booking } })

describe('TrackReservationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
  })

  it('a guest from a partner agency sees no prices or payment steps, and can review after the tour', async () => {
    respond({ ...trackedBooking({ status: 'COMPLETED', travelDate: inDays(-1), totalAmount: '0.00', balance: '0.00', contactEmail: null, contactPhone: '' }), partnerAgency: 'Island Hoppers Travel', hasReview: false })
    renderAt(`/bookings/track/${REF}?t=${TOKEN}`, routes)
    expect(await screen.findByRole('heading', { name: 'How was your tour?' })).toBeInTheDocument()
    expect(screen.getByText('Island Hoppers Travel')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Payment' })).not.toBeInTheDocument()
    expect(screen.queryByText('₱0')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Need to cancel?' })).not.toBeInTheDocument()
  })

  it('after the tour the lead can review and gets the link to share with the group', async () => {
    respond({ ...trackedBooking({ status: 'COMPLETED', travelDate: inDays(-1) }), numTravelers: 3, hasReview: false, reviewCount: 1, reviewKey: 'groupKeyGroupKeyGroup1' })
    renderAt(`/bookings/track/${REF}?t=${TOKEN}`, routes)
    expect(await screen.findByRole('heading', { name: 'How was your tour?' })).toBeInTheDocument()
    expect(screen.getByLabelText('Review link for your group')).toHaveValue(`${window.location.origin}/review/groupKeyGroupKeyGroup1`)
    expect(screen.getByTestId('group-review-link')).toHaveTextContent('Each of the 3 travelers can leave their own review')
  })

  it('no review form once every traveler has reviewed', async () => {
    respond({ ...trackedBooking({ status: 'COMPLETED', travelDate: inDays(-1) }), numTravelers: 2, hasReview: true, reviewCount: 2, reviewKey: 'groupKeyGroupKeyGroup1' })
    renderAt(`/bookings/track/${REF}?t=${TOKEN}`, routes)
    await screen.findByText(REF, { exact: false })
    expect(screen.queryByRole('heading', { name: 'How was your tour?' })).not.toBeInTheDocument()
  })

  it('takes the token from the emailed link, hides it from the address bar and shows the reservation', async () => {
    respond(trackedBooking({ travelDate: inDays(30) }))
    renderAt(`/bookings/track/${REF}?t=${TOKEN}`, routes)
    expect(await screen.findByRole('heading', { level: 1, name: new RegExp(REF) })).toBeInTheDocument()
    await waitFor(() => expect(location()).toBe(`/bookings/track/${REF}`))
    expect(getToken(REF)).toBe(TOKEN)
    expect(api.get).toHaveBeenCalledWith(`/bookings/track/${REF}`, { headers: { 'X-Booking-Token': TOKEN } })
    expect(screen.getAllByText('Pending review')).toHaveLength(2) // badge + history
    expect(screen.getByText('Unpaid')).toBeInTheDocument()
    expect(screen.getByTestId('balance')).toHaveTextContent('₱5,000')
    expect(screen.getByText('Juan Santos')).toBeInTheDocument()
    // Nothing to pay until we accept: then the 50% deposit; the rest in person on the tour day.
    expect(screen.queryByRole('heading', { name: 'How to pay' })).not.toBeInTheDocument()
    expect(screen.getByTestId('pay-plan')).toHaveTextContent('Deposit to confirm: ₱2,500, to pay once we accept your reservation. The rest is paid in person on the tour day.')
    expect(screen.queryByText('Reservation received!')).not.toBeInTheDocument()
  })

  it('shows the confirmation right after booking', async () => {
    saveToken(REF, TOKEN)
    respond(trackedBooking({ travelDate: inDays(30) }))
    render(
      <MemoryRouter initialEntries={[{ pathname: `/bookings/track/${REF}`, state: { justBooked: true } }]}>
        <SettingsContext.Provider value={{ settings, loading: false }}>
          <Routes>{routes}</Routes>
          <LocationProbe />
        </SettingsContext.Provider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Reservation received!')).toBeInTheDocument()
    expect(screen.getByTestId('reference-no')).toHaveTextContent(REF)
    expect(screen.getByText(/We sent a private link to maria@example.com/)).toBeInTheDocument()
  })

  it('without a link, offers to email a new one (same answer whoever asks)', async () => {
    const user = userEvent.setup()
    const message = 'If the reference number and email match a reservation, we sent a private link to that email address.'
    api.post.mockResolvedValue({ data: { success: true, data: null, message } })
    renderAt(`/bookings/track/${REF}`, routes)
    expect(api.get).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Reference number')).toHaveValue(REF)
    await user.type(screen.getByLabelText('Email used for the reservation'), 'maria@example.com')
    await user.click(screen.getByRole('button', { name: 'Email me a link' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/bookings/track/lookup', { referenceNo: REF, email: 'maria@example.com' })
  })

  it('forgets an old or wrong link', async () => {
    saveToken(REF, TOKEN)
    api.get.mockRejectedValue(apiError(404, 'Reservation not found, or the link has expired.'))
    renderAt(`/bookings/track/${REF}`, routes)
    expect(await screen.findByText(/This link is no longer valid/)).toBeInTheDocument()
    expect(getToken(REF)).toBeNull()
  })

  it('cancels a pending reservation with the private token', async () => {
    const user = userEvent.setup()
    saveToken(REF, TOKEN)
    const booking = trackedBooking({ travelDate: inDays(30) })
    respond(booking)
    api.post.mockResolvedValue({ data: { success: true, data: { ...booking, status: 'CANCELLED' } } })
    renderAt(`/bookings/track/${REF}`, routes)
    await user.click(await screen.findByRole('button', { name: 'Cancel reservation' }))
    expect(screen.getByText(/non-refundable/)).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Reason/), 'Change of plans')
    await user.click(screen.getByRole('button', { name: 'Yes, cancel my reservation' }))
    expect(await screen.findByText('Your reservation was cancelled.')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith(`/bookings/track/${REF}/cancel`, { reason: 'Change of plans' }, { headers: { 'X-Booking-Token': TOKEN } })
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel reservation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'How to pay' })).not.toBeInTheDocument()
  })

  it('explains when a confirmed reservation is past the online cancellation cutoff', async () => {
    saveToken(REF, TOKEN)
    respond(trackedBooking({ status: 'CONFIRMED', travelDate: inDays(1), tourPackage: { ...trackedBooking().tourPackage, cancellationCutoffDays: 2 } }))
    renderAt(`/bookings/track/${REF}`, routes)
    expect(await screen.findByText(/up to 2 days before the tour/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel reservation' })).not.toBeInTheDocument()
  })

  it('shows recorded payments and the remaining balance', async () => {
    saveToken(REF, TOKEN)
    respond(trackedBooking({ status: 'CONFIRMED', paymentStatus: 'PARTIALLY_PAID', travelDate: inDays(30), amountPaid: '1500.00', balance: '3500.00', payments: [{ id: 1, type: 'PAYMENT', amount: '1500.00', method: 'GCASH', paymentDate: '2026-12-16', isVoided: false }] }))
    renderAt(`/bookings/track/${REF}`, routes)
    expect(await screen.findByText('Partially paid')).toBeInTheDocument()
    expect(screen.getByText(/· GCash/)).toBeInTheDocument()
    expect(screen.getByTestId('balance')).toHaveTextContent('₱3,500')
  })

  describe('After booking', () => {
    it('"I\'ve paid": sends the payment reference and shows that it is being checked', async () => {
      const user = userEvent.setup()
      saveToken(REF, TOKEN)
      const booking = trackedBooking({ acceptedAt: '2026-12-18T03:00:00.000Z', travelDate: inDays(30), paymentClaim: null })
      respond(booking)
      api.post.mockResolvedValue({ data: { success: true, message: 'Thank you! We will check your payment.', data: { ...booking, paymentClaim: { reference: 'WISE-778', amount: '5000.00', note: null, claimedAt: '2026-12-19T03:00:00.000Z' } } } })
      renderAt(`/bookings/track/${REF}`, routes)
      await user.click(await screen.findByRole('button', { name: 'I’ve paid' }))
      await user.click(screen.getByRole('button', { name: 'Send to our team' }))
      expect(await screen.findByText('Enter the reference, or add a screenshot below')).toBeInTheDocument()
      expect(api.post).not.toHaveBeenCalled()
      await user.type(screen.getByLabelText(/Payment reference/), ' WISE-778 ')
      await user.type(screen.getByLabelText(/Amount paid/), '2500')
      await user.click(screen.getByRole('button', { name: 'Send to our team' }))
      expect(api.post).toHaveBeenCalledWith(`/bookings/track/${REF}/payment-claim`, { reference: 'WISE-778', amount: 2500 }, { headers: { 'X-Booking-Token': TOKEN }, timeout: 90000 })
      expect(await screen.findByText('We are checking your payment')).toBeInTheDocument()
    })

    it('"I\'ve paid" with a screenshot: no reference needed, sent as a form with the image', async () => {
      // applyAccept off: let the test hand over a non-image, as an older phone browser might.
      const user = userEvent.setup({ applyAccept: false })
      saveToken(REF, TOKEN)
      URL.createObjectURL = vi.fn(() => 'blob:preview')
      URL.revokeObjectURL = vi.fn()
      const booking = trackedBooking({ acceptedAt: '2026-12-18T03:00:00.000Z', travelDate: inDays(30), paymentClaim: null })
      respond(booking)
      api.post.mockResolvedValue({ data: { success: true, data: { ...booking, paymentClaim: { reference: null, amount: null, note: null, claimedAt: '2026-12-19T03:00:00.000Z', hasProof: true } } } })
      renderAt(`/bookings/track/${REF}`, routes)
      await user.click(await screen.findByRole('button', { name: 'I’ve paid' }))
      // Not an image: refused before sending.
      await user.upload(screen.getByLabelText('Add a screenshot'), new File(['%PDF'], 'receipt.pdf', { type: 'application/pdf' }))
      expect(screen.getByRole('alert')).toHaveTextContent('Choose a JPG, PNG or WebP image')
      const shot = new File(['png-bytes'], 'gcash.png', { type: 'image/png' })
      await user.upload(screen.getByLabelText('Add a screenshot'), shot)
      expect(screen.getByAltText('Your payment screenshot')).toHaveAttribute('src', 'blob:preview')
      expect(screen.getByText(/Payment reference/)).toHaveTextContent('(optional)')
      await user.click(screen.getByRole('button', { name: 'Send to our team' }))
      await waitFor(() => expect(api.post).toHaveBeenCalled())
      const [url, body, config] = api.post.mock.calls[0]
      expect(url).toBe(`/bookings/track/${REF}/payment-claim`)
      expect(body).toBeInstanceOf(FormData)
      expect(body.get('proof')).toBe(shot)
      expect(body.get('reference')).toBeNull()
      expect(config.headers).toEqual({ 'X-Booking-Token': TOKEN })
      expect(await screen.findByText('We are checking your payment')).toBeInTheDocument()
      expect(screen.getByText(/screenshot sent/)).toBeInTheDocument()
    })

    it('is not offered once fully paid', async () => {
      saveToken(REF, TOKEN)
      respond(trackedBooking({ status: 'CONFIRMED', paymentStatus: 'PAID', travelDate: inDays(30), amountPaid: '5000.00', balance: '0.00' }))
      renderAt(`/bookings/track/${REF}`, routes)
      expect(await screen.findByTestId('balance')).toHaveTextContent('₱0')
      expect(screen.queryByRole('button', { name: 'I’ve paid' })).not.toBeInTheDocument()
    })

    it('after the cutoff, offers a cancellation request instead', async () => {
      const user = userEvent.setup()
      saveToken(REF, TOKEN)
      const booking = trackedBooking({ status: 'CONFIRMED', travelDate: inDays(1), tourPackage: { ...trackedBooking().tourPackage, cancellationCutoffDays: 2 } })
      respond(booking)
      api.post.mockResolvedValue({ data: { success: true, data: { ...booking, cancelRequest: { requestedAt: '2026-12-19T03:00:00.000Z', reason: 'Flight moved' } } } })
      renderAt(`/bookings/track/${REF}`, routes)
      await user.click(await screen.findByRole('button', { name: 'Request cancellation' }))
      await user.type(screen.getByLabelText(/Reason/), 'Flight moved')
      await user.click(screen.getByRole('button', { name: 'Send cancellation request' }))
      expect(api.post).toHaveBeenCalledWith(`/bookings/track/${REF}/cancel-request`, { reason: 'Flight moved' }, { headers: { 'X-Booking-Token': TOKEN } })
      expect(await screen.findByText(/You asked to cancel on/)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Request cancellation' })).not.toBeInTheDocument()
    })

    it('shows the pick-up time staff set', async () => {
      saveToken(REF, TOKEN)
      respond(trackedBooking({ travelDate: inDays(30), pickupTime: '06:45' }))
      renderAt(`/bookings/track/${REF}`, routes)
      expect(await screen.findByText(/pick-up at 6:45 AM/)).toBeInTheDocument()
    })
  })

  describe('Pick-up location', () => {
    it('lets the customer add their pick-up location and shows it', async () => {
      const user = userEvent.setup()
      saveToken(REF, TOKEN)
      const booking = trackedBooking({ travelDate: inDays(30), meetingPlace: null })
      respond(booking)
      api.patch.mockResolvedValue({ data: { success: true, data: { ...booking, meetingPlace: 'Hotel Centro' } } })
      renderAt(`/bookings/track/${REF}`, routes)
      expect(await screen.findByText('Not given yet')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Add' }))
      await user.type(screen.getByLabelText(/^Pick-up location/), ' Hotel Centro ')
      await user.click(screen.getByRole('button', { name: 'Save pick-up location' }))
      expect(await screen.findByText('Hotel Centro')).toBeInTheDocument()
      expect(api.patch).toHaveBeenCalledWith(`/bookings/track/${REF}/meeting-place`, { meetingPlace: 'Hotel Centro' }, { headers: { 'X-Booking-Token': TOKEN } })
      expect(screen.getByText(/Pick-up location saved/)).toBeInTheDocument()
    })

    it('cannot be changed once the reservation is cancelled', async () => {
      saveToken(REF, TOKEN)
      respond(trackedBooking({ status: 'CANCELLED', travelDate: inDays(30), meetingPlace: 'Hotel Centro' }))
      renderAt(`/bookings/track/${REF}`, routes)
      expect(await screen.findByText('Hotel Centro')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Change' })).not.toBeInTheDocument()
    })
  })

  describe('Pay with Wise', () => {
    const WISE = 'https://wise.com/pay/business/onitpalawan'
    const withWise = (option = {}) => ({ ...settings, payment_instructions: { intro: null, options: [{ method: 'GCASH', label: 'GCash' }, { method: 'WISE', label: 'Wise', paymentLink: WISE, prefillAmount: true, ...option }] } })
    // Accepted, ₱1,000 of the ₱2,500 deposit already received.
    const accepted = (extra = {}) => trackedBooking({ acceptedAt: '2026-12-18T03:00:00.000Z', travelDate: inDays(30), amountPaid: '1000.00', balance: '4000.00', depositDue: '1500.00', ...extra })

    it('opens Wise with the rest of the 50% deposit and the reference filled in once accepted', async () => {
      saveToken(REF, TOKEN)
      respond(accepted())
      renderAt(`/bookings/track/${REF}`, routes, { settings: withWise() })
      expect(await screen.findByText('Accepted: deposit due')).toBeInTheDocument()
      const link = await screen.findByRole('link', { name: /Pay with Wise/ })
      expect(link).toHaveAttribute('href', `${WISE}?amount=1500.00&currency=PHP&description=${REF}`)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    })

    it('leaves the amount to the customer when the agency turned that off', async () => {
      saveToken(REF, TOKEN)
      respond(accepted())
      renderAt(`/bookings/track/${REF}`, routes, { settings: withWise({ prefillAmount: false }) })
      expect(await screen.findByRole('link', { name: /Pay with Wise/ })).toHaveAttribute('href', `${WISE}?description=${REF}`)
    })

    it('is not offered before we accept, after the deposit is in, or for a link that is not a Wise link', async () => {
      saveToken(REF, TOKEN)
      respond(accepted({ acceptedAt: null }))
      const first = renderAt(`/bookings/track/${REF}`, routes, { settings: withWise() })
      expect(await screen.findByTestId('balance')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /Pay with Wise/ })).not.toBeInTheDocument()
      first.unmount()
      // Confirmed: the deposit is in and the rest is paid in person.
      respond(trackedBooking({ status: 'CONFIRMED', travelDate: inDays(30), amountPaid: '2500.00', balance: '2500.00', depositDue: '0.00', acceptedAt: '2026-12-18T03:00:00.000Z' }))
      const second = renderAt(`/bookings/track/${REF}`, routes, { settings: withWise() })
      expect(await screen.findByTestId('pay-plan')).toHaveTextContent('Please pay the remaining ₱2,500 in person on the tour day.')
      expect(screen.queryByRole('heading', { name: 'How to pay' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'I’ve paid' })).not.toBeInTheDocument()
      second.unmount()
      respond(accepted())
      renderAt(`/bookings/track/${REF}`, routes, { settings: withWise({ paymentLink: 'javascript:alert(1)' }) })
      expect(await screen.findByRole('heading', { name: 'How to pay' })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /Pay with Wise/ })).not.toBeInTheDocument()
    })
  })

  describe('GCash QR code and bank details', () => {
    const QR = 'https://res.cloudinary.com/demo/image/upload/v1/site/gcash-qr.png'
    const local = { ...settings, payment_instructions: { intro: null, options: [
      { method: 'GCASH', label: 'GCash', accountName: 'Juan Dela Cruz', accountNumber: '0917 123 4567', qrUrl: QR, logoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/site/gcash-logo.png' },
      { method: 'BANK_TRANSFER', label: 'BPI', bankName: 'BPI', accountName: 'Juan Dela Cruz', accountNumber: '1234-5678-90' },
      { method: 'CASH', label: 'Cash', details: 'Pay at our office.', qrUrl: QR },
    ] } }

    it('shows each QR code only when asked, and lets the customer copy the numbers', async () => {
      const user = userEvent.setup()
      const writeText = vi.fn().mockResolvedValue()
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      saveToken(REF, TOKEN)
      respond(trackedBooking({ acceptedAt: '2026-12-18T03:00:00.000Z', travelDate: inDays(30) }))
      renderAt(`/bookings/track/${REF}`, routes, { settings: local })
      // Codes are hidden until the customer opens the one they want.
      expect(await screen.findByText('1234-5678-90')).toBeInTheDocument()
      expect(screen.queryByRole('img', { name: 'GCash QR code' })).not.toBeInTheDocument()
      // The uploaded GCash logo sits beside its name; options without one get an icon instead.
      expect(document.querySelectorAll('img[src*="gcash-logo.png"]')).toHaveLength(1)
      const buttons = screen.getAllByRole('button', { name: 'Show QR code' })
      expect(buttons).toHaveLength(1) // only GCash has one: cash never shows a code
      await user.click(buttons[0])
      const dialog = await screen.findByRole('dialog', { name: 'GCash' })
      expect(within(dialog).getByRole('img', { name: 'GCash QR code' })).toHaveAttribute('src', 'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_800,c_limit/v1/site/gcash-qr.png')
      expect(within(dialog).getByRole('link', { name: /Save picture/ })).toHaveAttribute('href', 'https://res.cloudinary.com/demo/image/upload/f_png,w_1000,c_limit,fl_attachment:gcash-qr-code/v1/site/gcash-qr.png')
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.getByText('1234-5678-90')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Copy mobile number' }))
      expect(writeText).toHaveBeenCalledWith('09171234567')
      expect(await screen.findByRole('button', { name: 'mobile number copied' })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Copy account number' }))
      expect(writeText).toHaveBeenLastCalledWith('1234-5678-90')
    })
  })

  it('asks for a review once the tour is completed', async () => {
    const user = userEvent.setup()
    saveToken(REF, TOKEN)
    respond(trackedBooking({ status: 'COMPLETED', paymentStatus: 'PAID', travelDate: inDays(-2), amountPaid: '5000.00', balance: '0.00' }))
    api.post.mockResolvedValue({ data: { success: true, message: 'Thank you! Your review will appear once approved.' } })
    renderAt(`/bookings/track/${REF}`, routes)
    await user.click(await screen.findByRole('button', { name: 'Send review' }))
    expect(await screen.findByText('Please choose a rating')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: '5 stars' }))
    await user.type(screen.getByLabelText(/Your review/), 'Amazing cave!')
    await user.click(screen.getByRole('button', { name: 'Send review' }))
    expect(await screen.findByText('Thank you! Your review will appear once approved.')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith(`/bookings/track/${REF}/review`, { rating: 5, comment: 'Amazing cave!', reviewerName: 'Maria Santos' }, { headers: { 'X-Booking-Token': TOKEN } })
    expect(screen.queryByRole('button', { name: 'Cancel reservation' })).not.toBeInTheDocument()
  })
})

describe('FindReservationPage', () => {
  it('validates the reference number', async () => {
    const user = userEvent.setup()
    renderAt('/bookings/track', routes)
    await user.type(screen.getByLabelText('Reference number'), 'bad')
    await user.type(screen.getByLabelText('Email used for the reservation'), 'maria@example.com')
    await user.click(screen.getByRole('button', { name: 'Email me a link' }))
    expect(await screen.findByText('Enter a valid reference number')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })
})
