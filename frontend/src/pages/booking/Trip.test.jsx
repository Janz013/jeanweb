import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import TripPage from './TripPage'
import TripTrackPage from './TripTrackPage'
import TourDetailPage from '../public/TourDetailPage'
import { renderAt, Route } from '../../test/renderWithRouter'
import { apiError, mockGet } from '../../test/mockApi'
import { tourDetail, trackedBooking } from '../../test/fixtures'
import { addToTrip, clearTrip, getTrip, tripItemFrom } from '../../lib/tripCart'
import { getToken } from '../../lib/trackingToken'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const SLUG = 'underground-river-tour'
const location = () => screen.getByTestId('location').textContent
const sched = (id) => tourDetail.schedules.find((s) => s.id === id)
const openTrip = () =>
  renderAt(
    '/trip',
    <>
      <Route path="/trip" element={<TripPage />} />
      <Route path="/trips/:referenceNo" element={<p>Trip page</p>} />
    </>,
  )

async function fillLead(user) {
  await user.type(screen.getByLabelText(/Lead traveler's full name/), 'Lito Ramos')
  await user.type(screen.getByLabelText('Email'), 'lito@example.com')
  await user.type(screen.getByLabelText('Mobile number'), '+44 7700 900123')
  await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
}

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  clearTrip()
  mockGet(api, { [`/tours/${SLUG}`]: { data: tourDetail } })
})

describe('Adding tours to a trip', () => {
  it('adds the chosen departure from the tour page', async () => {
    const user = userEvent.setup()
    renderAt(`/tours/${SLUG}`, <Route path="/tours/:slug" element={<TourDetailPage />} />)
    const card = (await screen.findAllByRole('radiogroup', { name: 'Departure dates' }))[0].closest('div.rounded-2xl')
    await user.click(within(card).getByRole('button', { name: /Add to my trip/ }))
    expect(getTrip()).toEqual([expect.objectContaining({ scheduleId: 2, slug: SLUG, numTravelers: 1, price: '2500.00' })])
    expect(within(card).getByRole('link', { name: /In your trip · View my trip \(1\)/ })).toHaveAttribute('href', '/trip')
  })
})

describe('TripPage', () => {
  it('shows an empty trip', () => {
    openTrip()
    expect(screen.getByRole('heading', { name: 'Your trip is empty' })).toBeInTheDocument()
  })

  it('sends every tour in one request, keeps the private link, empties the trip', async () => {
    const user = userEvent.setup()
    addToTrip(tripItemFrom(tourDetail, sched(3), 2))
    addToTrip(tripItemFrom(tourDetail, sched(4), 1))
    const trip = { referenceNo: 'TRP-261218-ABCDEF', totalAmount: '7500.00', bookings: [trackedBooking({ id: 1, referenceNo: 'OIP-261218-AAAAAA' }), trackedBooking({ id: 2, referenceNo: 'OIP-261218-BBBBBB' })] }
    api.post.mockResolvedValue({ status: 201, data: { success: true, data: { trip, guestAccessToken: 'tok_'.padEnd(43, 'z') } } })
    openTrip()
    expect(await screen.findByTestId('trip-total')).toHaveTextContent('₱7,500')
    await user.click(screen.getByRole('button', { name: 'Send 2 reservations' }))
    expect(await screen.findByText('Please agree to the Terms of Booking and the Privacy Policy')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    await fillLead(user)
    await user.type(screen.getByLabelText(/^Meeting place/, { selector: '#mp-4' }), 'Canvas Boutique Hotel')
    await user.click(screen.getByRole('button', { name: 'Send 2 reservations' }))
    await waitFor(() => expect(location()).toBe('/trips/TRP-261218-ABCDEF'))
    const [path, body, config] = api.post.mock.calls[0]
    expect(path).toBe('/bookings/trips')
    expect(body).toEqual({ items: [{ scheduleId: 3, numTravelers: 2 }, { scheduleId: 4, numTravelers: 1, meetingPlace: 'Canvas Boutique Hotel' }], contact: { name: 'Lito Ramos', email: 'lito@example.com', phone: '+44 7700 900123' }, acceptTerms: true })
    expect(config.headers['Idempotency-Key']).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    expect(getToken('TRP-261218-ABCDEF')).toMatch(/^tok_/)
    expect(getToken('OIP-261218-BBBBBB')).toMatch(/^tok_/)
    expect(getTrip()).toEqual([])
  })

  it('caps travelers at the per-reservation limit and lets a tour be removed', async () => {
    const user = userEvent.setup()
    addToTrip(tripItemFrom({ ...tourDetail, maxTravelersPerBooking: 3 }, sched(3), 1))
    addToTrip(tripItemFrom(tourDetail, sched(4), 1))
    openTrip()
    await screen.findByTestId('trip-total')
    const more = screen.getAllByRole('button', { name: 'One more traveler' })[0]
    await user.click(more)
    await user.click(more)
    expect(more).toBeDisabled()
    expect(getTrip()[0].numTravelers).toBe(3)
    await user.click(screen.getAllByRole('button', { name: /Remove Underground River Tour/ })[1])
    expect(getTrip()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Send 1 reservation' })).toBeInTheDocument()
  })

  it('marks a date that closed since it was added, and does not send', async () => {
    const user = userEvent.setup()
    addToTrip(tripItemFrom(tourDetail, { ...sched(3), id: 99 }, 1)) // no longer in the open dates
    openTrip()
    expect(await screen.findByText(/This date is no longer open/)).toBeInTheDocument()
    await fillLead(user)
    await user.click(screen.getByRole('button', { name: 'Send 1 reservation' }))
    expect(await screen.findByText('Please fix the tours marked in red first.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('names the tour the server refused; nothing is booked and the trip is kept', async () => {
    const user = userEvent.setup()
    addToTrip(tripItemFrom(tourDetail, sched(3), 1))
    addToTrip(tripItemFrom(tourDetail, sched(4), 2))
    api.post.mockRejectedValue(apiError(409, 'Underground River Tour on Dec 18, 2026: This schedule is no longer open for reservations', [{ field: 'items[1]', message: 'This schedule is no longer open for reservations' }]))
    openTrip()
    await screen.findByTestId('trip-total')
    await fillLead(user)
    await user.click(screen.getByRole('button', { name: 'Send 2 reservations' }))
    expect(await screen.findByText(/Nothing was booked: change that tour and send again/)).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(within(items[1]).getByRole('alert')).toHaveTextContent('This schedule is no longer open for reservations')
    expect(within(items[0]).queryByRole('alert')).not.toBeInTheDocument()
    expect(getTrip()).toHaveLength(2)
  })
})

describe('TripTrackPage', () => {
  it('opens with the emailed link, hides the token from the address bar, lists every reservation', async () => {
    const trip = { referenceNo: 'TRP-261218-ABCDEF', contactName: 'Lito Ramos', contactEmail: 'lito@example.com', totalAmount: '7500.00', bookings: [trackedBooking({ id: 1, referenceNo: 'OIP-261218-AAAAAA', status: 'CONFIRMED' })] }
    mockGet(api, { '/bookings/trips/TRP-261218-ABCDEF': { data: trip } })
    renderAt('/trips/TRP-261218-ABCDEF?t=tok_from_email_123456789', <Route path="/trips/:referenceNo" element={<TripTrackPage />} />)
    expect(await screen.findByRole('heading', { name: 'TRP-261218-ABCDEF' })).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/bookings/trips/TRP-261218-ABCDEF', { headers: { 'X-Booking-Token': 'tok_from_email_123456789' } })
    await waitFor(() => expect(location()).toBe('/trips/TRP-261218-ABCDEF'))
    expect(screen.getByRole('link', { name: /Underground River Tour/ })).toHaveAttribute('href', '/bookings/track/OIP-261218-AAAAAA')
    expect(getToken('OIP-261218-AAAAAA')).toBe('tok_from_email_123456789')
  })

  it('asks for a new link when the link is not valid', async () => {
    mockGet(api, { '/bookings/trips/TRP-261218-ABCDEF': apiError(404, 'Trip not found') })
    renderAt('/trips/TRP-261218-ABCDEF?t=bad_token_123456789012', <Route path="/trips/:referenceNo" element={<TripTrackPage />} />)
    expect(await screen.findByText(/This link is not valid any more/)).toBeInTheDocument()
  })
})
