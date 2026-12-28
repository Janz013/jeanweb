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
// Reserve now on the tour page passes the date, joiners/private and the number of travelers.
const renderWizard = (url = `/book/${SLUG}?schedule=4&type=JOINERS&travelers=2`) =>
  renderAt(
    url,
    <>
      <Route path="/book/:slug" element={<BookingWizardPage />} />
      <Route path="/tours/:slug" element={<p>Tour page</p>} />
      <Route path="/bookings/track/:referenceNo" element={<p>Tracking page</p>} />
    </>,
  )

const location = () => screen.getByTestId('location').textContent
const cont = (user) => user.click(screen.getByRole('button', { name: /continue/i }))

async function fillUpToReview(user) {
  await screen.findByRole('heading', { name: 'Choose your departure date' })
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

    await waitFor(() => expect(location()).toBe('/bookings/track/BKG-261216-AB12CD'))
    expect(api.post).toHaveBeenCalledTimes(1)
    const [path, body, config] = api.post.mock.calls[0]
    expect(path).toBe('/bookings')
    expect(body).toEqual({
      scheduleId: 4,
      tourType: 'JOINERS',
      numTravelers: 2,
      contact: { name: 'Maria Santos', email: 'maria@example.com', phone: '0917 555 0101' },
      acceptTerms: true,
    })
    expect(config.headers['Idempotency-Key']).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    // The private token is kept for this tab; the draft is gone.
    expect(getToken('BKG-261216-AB12CD')).toMatch(/^tok_/)
    expect(loadDraft(SLUG)).toBeNull()
  })

  it('every open date can be picked; there is no separate travelers step', async () => {
    const user = userEvent.setup()
    renderWizard()
    await screen.findByRole('heading', { name: 'Choose your departure date' })
    screen.getAllByRole('radio').forEach((r) => expect(r).toBeEnabled())
    expect(screen.queryByText(/seats? left|fully booked/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Travelers', { selector: 'li *, li' })).not.toBeInTheDocument() // not in the progress steps
    await user.click(screen.getAllByRole('radio')[1])
    await cont(user)
    expect(await screen.findByRole('heading', { name: 'Lead traveler details' })).toBeInTheDocument()
    expect(screen.queryByLabelText('How many travelers?')).not.toBeInTheDocument()
  })

  it('from the tour page (no date yet): the date must be picked before moving on', async () => {
    const user = userEvent.setup()
    renderWizard(`/book/${SLUG}?type=JOINERS&travelers=2`)
    await screen.findByRole('heading', { name: 'Choose your departure date' })
    screen.getAllByRole('radio').forEach((r) => expect(r).not.toBeChecked())
    await cont(user)
    expect(screen.getByRole('heading', { name: 'Choose your departure date' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Lead traveler details' })).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('radio')[0])
    await cont(user)
    expect(await screen.findByRole('heading', { name: 'Lead traveler details' })).toBeInTheDocument()
  })

  it('sends the guest back to the tour page when travelers were not chosen there', async () => {
    renderWizard(`/book/${SLUG}?schedule=4`)
    await waitFor(() => expect(location()).toBe(`/tours/${SLUG}`))
  })

  it('sends the guest back to the tour page when the number is outside the limits', async () => {
    renderWizard(`/book/${SLUG}?schedule=4&type=JOINERS&travelers=25`)
    await waitFor(() => expect(location()).toBe(`/tours/${SLUG}`))
  })

  it('sends the pick-up location the customer typed', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ status: 201, data: { success: true, data: { booking: trackedBooking(), guestAccessToken: 'tok_'.padEnd(43, 'x') } } })
    renderWizard()
    await screen.findByRole('heading', { name: 'Choose your departure date' })
    await cont(user)
    await screen.findByRole('heading', { name: 'Lead traveler details' })
    expect(screen.getByText(/For this tour: Hotel pick-up within the city/)).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Lead traveler's full name/), 'Maria Santos')
    await user.type(screen.getByLabelText('Email'), 'maria@example.com')
    await user.type(screen.getByLabelText('Mobile number'), '0917 555 0101')
    await user.type(screen.getByLabelText(/^Pick-up location/), '  Hotel Centro, Rizal Ave  ')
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
    await fillUpToReview(user)
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    expect(await screen.findByText(/You will not be booked twice/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    await waitFor(() => expect(location()).toBe('/bookings/track/BKG-261216-AB12CD'))
    const keys = api.post.mock.calls.map((c) => c[2].headers['Idempotency-Key'])
    expect(keys[0]).toBe(keys[1])
  })

  it('shows server field errors on the right step', async () => {
    const user = userEvent.setup()
    api.post.mockRejectedValue(apiError(422, 'Please check the highlighted fields', [{ field: 'contact.email', message: 'Enter a valid email' }]))
    renderWizard()
    await fillUpToReview(user)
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

describe('BookingWizardPage: joiners or private', () => {
  const both = { ...tourDetail, offersJoiners: true, offersPrivate: true, privatePrice: '4000.00' }
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    mockGet(api, { [`/tours/${SLUG}`]: { data: both } })
    api.post.mockResolvedValue({ status: 201, data: { success: true, data: { booking: trackedBooking(), guestAccessToken: 'tok_'.padEnd(43, 'x') } } })
  })

  it('sends the type and number chosen on the tour page, priced per person', async () => {
    const user = userEvent.setup()
    renderWizard(`/book/${SLUG}?schedule=4&type=PRIVATE&travelers=2`)
    await fillUpToReview(user)
    expect(screen.queryByRole('radiogroup', { name: 'Tour type' })).not.toBeInTheDocument() // chosen on the tour page
    expect(screen.getByText('Private tour', { selector: 'dd' })).toBeInTheDocument()
    expect(screen.getByTestId('summary-total')).toHaveTextContent('₱8,000')
    // Changing them goes back to the tour page.
    expect(screen.getAllByRole('link', { name: 'Change' })[0]).toHaveAttribute('href', `/tours/${SLUG}`)
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    expect(api.post.mock.calls[0][1]).toMatchObject({ scheduleId: 4, tourType: 'PRIVATE', numTravelers: 2 })
  })

  it('sends the guest back to the tour page when joiners or private was not chosen', async () => {
    renderWizard(`/book/${SLUG}?schedule=4&travelers=2`)
    await waitFor(() => expect(location()).toBe(`/tours/${SLUG}`))
  })

  it('a private-only tour sends private without asking', async () => {
    mockGet(api, { [`/tours/${SLUG}`]: { data: { ...both, offersJoiners: false } } })
    const user = userEvent.setup()
    renderWizard(`/book/${SLUG}?schedule=4&travelers=1`)
    await fillUpToReview(user)
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    expect(api.post.mock.calls[0][1]).toMatchObject({ tourType: 'PRIVATE' })
  })
})

describe('BookingWizardPage: private vehicles', () => {
  const tour = { ...tourDetail, offersPrivate: true, privatePrice: '3500.00', privateVehicles: [{ id: 'sedan1', name: 'Sedan (up to 3)', price: '3500.00' }, { id: 'van001', name: 'Van (up to 12)', price: '6000.00' }] }
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    mockGet(api, { [`/tours/${SLUG}`]: { data: tour } })
  })

  it('sends the chosen vehicle and shows its price once', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ status: 201, data: { success: true, data: { booking: trackedBooking(), guestAccessToken: 'tok_'.padEnd(43, 'x') } } })
    renderWizard(`/book/${SLUG}?schedule=4&type=PRIVATE&vehicle=van001&travelers=5`)
    await fillUpToReview(user)
    expect(screen.getByTestId('summary-type')).toHaveTextContent('Private · Van (up to 12)')
    expect(screen.getByTestId('summary-total')).toHaveTextContent('₱6,000')
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    await user.click(screen.getByRole('button', { name: 'Send reservation' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    expect(api.post.mock.calls[0][1]).toMatchObject({ tourType: 'PRIVATE', vehicleId: 'van001', numTravelers: 5 })
  }, 15000)

  it('goes back to the tour page when no vehicle was chosen', async () => {
    renderWizard(`/book/${SLUG}?schedule=4&type=PRIVATE&travelers=5`)
    expect(await screen.findByText('Tour page')).toBeInTheDocument()
  })
})
