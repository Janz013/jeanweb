import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import BookingWizardPage from './BookingWizardPage'
import { renderAt, Route } from '../../test/renderWithRouter'
import { apiError, mockGet } from '../../test/mockApi'
import { tourDetail, trackedBooking } from '../../test/fixtures'
import { getToken } from '../../lib/trackingToken'
import { loadDraft } from '../../lib/bookingDraft'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const SLUG = 'underground-river-tour'
const renderWizard = (url = `/book/${SLUG}?schedule=4`) =>
  renderAt(
    url,
    <>
      <Route path="/book/:slug" element={<BookingWizardPage />} />
      <Route path="/bookings/track/:referenceNo" element={<p>Tracking page</p>} />
    </>,
  )

const location = () => screen.getByTestId('location').textContent
const cont = (user) => user.click(screen.getByRole('button', { name: /continue/i }))

async function fillUpToReview(user, { travelers = 2 } = {}) {
  await screen.findByRole('heading', { name: 'Choose your departure date' })
  await cont(user)
  await screen.findByRole('heading', { name: 'How many are travelling?' })
  for (let i = 1; i < travelers; i++) await user.click(screen.getByRole('button', { name: 'Add a traveler' }))
  await cont(user)
  await screen.findByRole('heading', { name: 'Lead traveler details' })
  await user.type(screen.getByLabelText(/Lead traveler's full name/), 'Maria Santos')
  await user.type(screen.getByLabelText('Email'), 'maria@example.com')
  await user.type(screen.getByLabelText('Mobile number'), '0917 555 0101')
  await cont(user)
  await screen.findByRole('heading', { name: 'Review and send your reservation' })
}

describe('BookingWizardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    mockGet(api, { [`/tours/${SLUG}`]: { data: tourDetail } })
  })

  it('walks through every step and sends one reservation with an Idempotency-Key', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ status: 201, data: { success: true, data: { booking: trackedBooking(), guestAccessToken: 'tok_'.padEnd(43, 'x') } } })
    renderWizard()
    await fillUpToReview(user)

    // Review shows what will be sent.
    expect(screen.getByText('Maria Santos', { selector: 'dd' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Lead traveler' })).toBeInTheDocument()
    expect(screen.queryByText(/Traveler 2/)).not.toBeInTheDocument() // no per-traveler details
    expect(screen.getByTestId('summary-total')).toHaveTextContent('₱5,000')

    // Must agree to the policy first.
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    expect(await screen.findByText('Please agree to the Terms of Booking and the Privacy Policy')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Terms of Booking' })).toHaveAttribute('href', '/terms')
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy')
    expect(api.post).not.toHaveBeenCalled()

    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))

    await waitFor(() => expect(location()).toBe('/bookings/track/OIP-261216-AB12CD'))
    expect(api.post).toHaveBeenCalledTimes(1)
    const [path, body, config] = api.post.mock.calls[0]
    expect(path).toBe('/bookings')
    expect(body).toEqual({
      scheduleId: 4,
      numTravelers: 2,
      contact: { name: 'Maria Santos', email: 'maria@example.com', phone: '0917 555 0101' },
      acceptTerms: true,
    })
    expect(config.headers['Idempotency-Key']).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    // The private token is kept for this tab; the draft is gone.
    expect(getToken('OIP-261216-AB12CD')).toMatch(/^tok_/)
    expect(loadDraft(SLUG)).toBeNull()
  })

  it('every open date can be picked; travelers are limited only per reservation', async () => {
    const user = userEvent.setup()
    renderWizard(`/book/${SLUG}`)
    await screen.findByRole('heading', { name: 'Choose your departure date' })
    screen.getAllByRole('radio').forEach((r) => expect(r).toBeEnabled())
    expect(screen.queryByText(/seats? left|fully booked/i)).not.toBeInTheDocument()
    await cont(user)
    expect(await screen.findByText('Please choose a departure date')).toBeInTheDocument()

    await user.click(screen.getAllByRole('radio')[0])
    await cont(user)
    await screen.findByRole('heading', { name: 'How many are travelling?' })
    expect(screen.getByText('Between 1 and 20 per reservation.')).toBeInTheDocument()
    const input = screen.getByLabelText('How many travelers?')
    await user.clear(input)
    await user.type(input, '25')
    await cont(user)
    expect(await screen.findByText(/At most 20 travelers per reservation/)).toBeInTheDocument()
    await user.clear(input)
    await user.type(input, '20')
    await cont(user)
    expect(await screen.findByRole('heading', { name: 'Lead traveler details' })).toBeInTheDocument()
  })

  it('sends the meeting place the customer typed', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ status: 201, data: { success: true, data: { booking: trackedBooking(), guestAccessToken: 'tok_'.padEnd(43, 'x') } } })
    renderWizard()
    await screen.findByRole('heading', { name: 'Choose your departure date' })
    await cont(user)
    await screen.findByRole('heading', { name: 'How many are travelling?' })
    await cont(user)
    await screen.findByRole('heading', { name: 'Lead traveler details' })
    expect(screen.getByText(/For this tour: Hotel pick-up within the city/)).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Lead traveler's full name/), 'Maria Santos')
    await user.type(screen.getByLabelText('Email'), 'maria@example.com')
    await user.type(screen.getByLabelText('Mobile number'), '0917 555 0101')
    await user.type(screen.getByLabelText(/^Meeting place/), '  Hotel Centro, Rizal Ave  ')
    await cont(user)
    await screen.findByRole('heading', { name: 'Review and send your reservation' })
    expect(screen.getByText('Hotel Centro, Rizal Ave', { exact: false, selector: 'dd' })).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(api.post.mock.calls[0][1].meetingPlace).toBe('Hotel Centro, Rizal Ave')
  })

  it('checks contact details before moving on', async () => {
    const user = userEvent.setup()
    renderWizard()
    await screen.findByRole('heading', { name: 'Choose your departure date' })
    await cont(user)
    await cont(user)
    await screen.findByRole('heading', { name: 'Lead traveler details' })
    await cont(user)
    expect(await screen.findByText('Please enter your full name')).toBeInTheDocument()
    expect(screen.getByText('Please enter your email')).toBeInTheDocument()
    expect(screen.getByText('Please enter your mobile number')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Email'), 'not-an-email')
    await user.type(screen.getByLabelText('Mobile number'), 'abc')
    await cont(user)
    expect(await screen.findByText('Please enter a valid email')).toBeInTheDocument()
    expect(screen.getByText('Please enter a valid phone number')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Lead traveler details' })).toBeInTheDocument()
  })

  it('goes back to the date step with fresh dates when the date closed meanwhile', async () => {
    const user = userEvent.setup()
    api.post.mockRejectedValue(apiError(409, 'This schedule is no longer open for reservations'))
    renderWizard()
    await fillUpToReview(user)
    const getsBefore = api.get.mock.calls.length
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    expect(await screen.findByRole('heading', { name: 'Choose your departure date' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('This schedule is no longer open for reservations. Please choose another date.')
    expect(api.get.mock.calls.length).toBeGreaterThan(getsBefore)
  })

  it('re-sends with the same key after a network error, so nobody is booked twice', async () => {
    const user = userEvent.setup()
    api.post.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce({ status: 200, data: { success: true, data: { booking: trackedBooking(), guestAccessToken: 'tok_'.padEnd(43, 'y') } } })
    renderWizard()
    await fillUpToReview(user, { travelers: 1 })
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    expect(await screen.findByText(/You will not be booked twice/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    await waitFor(() => expect(location()).toBe('/bookings/track/OIP-261216-AB12CD'))
    const keys = api.post.mock.calls.map((c) => c[2].headers['Idempotency-Key'])
    expect(keys[0]).toBe(keys[1])
  })

  it('shows server field errors on the right step', async () => {
    const user = userEvent.setup()
    api.post.mockRejectedValue(apiError(422, 'Please check the highlighted fields', [{ field: 'contact.email', message: 'Enter a valid email' }]))
    renderWizard()
    await fillUpToReview(user, { travelers: 1 })
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    expect(await screen.findByRole('heading', { name: 'Lead traveler details' })).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email')).toBeInTheDocument()
  })

  it('keeps what was typed after a page refresh', async () => {
    const user = userEvent.setup()
    const first = renderWizard()
    await screen.findByRole('heading', { name: 'Choose your departure date' })
    await cont(user)
    await cont(user)
    await user.type(await screen.findByLabelText(/Lead traveler's full name/), 'Maria Santos')
    first.unmount()

    renderWizard(`/book/${SLUG}`)
    expect(await screen.findByRole('heading', { name: 'Lead traveler details' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Lead traveler's full name/)).toHaveValue('Maria Santos')
  })

  it('shows not found for an unknown tour', async () => {
    renderWizard('/book/nope')
    expect(await screen.findByText(/not found|couldn.t find/i)).toBeInTheDocument()
  })
})
