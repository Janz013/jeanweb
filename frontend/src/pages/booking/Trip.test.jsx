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
  it('adds the tour from the tour page, asking for the date in a pop-up', async () => {
    const user = userEvent.setup()
    renderAt(`/tours/${SLUG}`, <Route path="/tours/:slug" element={<TourDetailPage />} />)
    const card = (await screen.findAllByRole('group', { name: 'Number of travelers' }))[0].closest('div.rounded-2xl')
    // Travelers start at 0: the tour can't go in the trip until the guest chooses how many.
    await user.click(within(card).getByRole('button', { name: /Add to my trip/ }))
    expect(within(card).getByRole('alert')).toHaveTextContent('Please choose how many travelers first.')
    expect(getTrip()).toEqual([])
    await user.click(within(card).getByRole('button', { name: 'One more traveler' }))
    await user.click(within(card).getByRole('button', { name: 'One more traveler' }))
    expect(within(card).getByText(/2 × ₱2,500/)).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: /Add to my trip/ }))
    const dialog = screen.getByRole('dialog', { name: 'Pick a date' })
    const add = within(dialog).getByRole('button', { name: /Add to my trip/ })
    expect(add).toBeDisabled()
    const dates = within(dialog).getAllByRole('radio')
    expect(dates[0]).toHaveTextContent('Pick-up 7:00 AM')
    await user.click(dates[1])
    await user.click(add)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(getTrip()).toEqual([expect.objectContaining({ scheduleId: 3, slug: SLUG, numTravelers: 2, price: '2500.00' })])
    expect(within(card).getByRole('status')).toHaveTextContent('Added for Dec 17')
    expect(within(card).getByRole('link', { name: 'View my trip (1)' })).toHaveAttribute('href', '/trip')
  })

  it('closes the date pop-up with Escape without adding', async () => {
    const user = userEvent.setup()
    renderAt(`/tours/${SLUG}`, <Route path="/tours/:slug" element={<TourDetailPage />} />)
    const card = (await screen.findAllByRole('group', { name: 'Number of travelers' }))[0].closest('div.rounded-2xl')
    await user.click(within(card).getByRole('button', { name: 'One more traveler' }))
    await user.click(within(card).getByRole('button', { name: /Add to my trip/ }))
    await user.click(within(screen.getByRole('dialog')).getAllByRole('radio')[0])
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(getTrip()).toEqual([])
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
    const trip = { referenceNo: 'TRP-261218-ABCDEF', totalAmount: '7500.00', bookings: [trackedBooking({ id: 1, referenceNo: 'BKG-261218-AAAAAA' }), trackedBooking({ id: 2, referenceNo: 'BKG-261218-BBBBBB' })] }
    api.post.mockResolvedValue({ status: 201, data: { success: true, data: { trip, guestAccessToken: 'tok_'.padEnd(43, 'z') } } })
    openTrip()
    expect(await screen.findByTestId('trip-total')).toHaveTextContent('₱7,500')
    await user.click(screen.getByRole('button', { name: 'Send 2 reservations' }))
    expect(await screen.findByText('Please agree to the Terms of Booking and the Privacy Policy')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    await fillLead(user)
    await user.type(screen.getByLabelText(/^Pick-up location/, { selector: '#mp-4' }), 'Canvas Boutique Hotel')
    await user.click(screen.getByRole('button', { name: 'Send 2 reservations' }))
    await waitFor(() => expect(location()).toBe('/trips/TRP-261218-ABCDEF'))
    const [path, body, config] = api.post.mock.calls[0]
    expect(path).toBe('/bookings/trips')
    expect(body).toEqual({ items: [{ scheduleId: 3, numTravelers: 2, tourType: 'JOINERS' }, { scheduleId: 4, numTravelers: 1, tourType: 'JOINERS', meetingPlace: 'Canvas Boutique Hotel' }], contact: { name: 'Lito Ramos', email: 'lito@example.com', phone: '+44 7700 900123' }, acceptTerms: true })
    expect(config.headers['Idempotency-Key']).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    expect(getToken('TRP-261218-ABCDEF')).toMatch(/^tok_/)
    expect(getToken('BKG-261218-BBBBBB')).toMatch(/^tok_/)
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
    const trip = { referenceNo: 'TRP-261218-ABCDEF', contactName: 'Lito Ramos', contactEmail: 'lito@example.com', totalAmount: '7500.00', bookings: [trackedBooking({ id: 1, referenceNo: 'BKG-261218-AAAAAA', status: 'CONFIRMED' })] }
    mockGet(api, { '/bookings/trips/TRP-261218-ABCDEF': { data: trip } })
    renderAt('/trips/TRP-261218-ABCDEF?t=tok_from_email_123456789', <Route path="/trips/:referenceNo" element={<TripTrackPage />} />)
    expect(await screen.findByRole('heading', { name: 'TRP-261218-ABCDEF' })).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/bookings/trips/TRP-261218-ABCDEF', { headers: { 'X-Booking-Token': 'tok_from_email_123456789' } })
    await waitFor(() => expect(location()).toBe('/trips/TRP-261218-ABCDEF'))
    expect(screen.getByRole('link', { name: /Underground River Tour/ })).toHaveAttribute('href', '/bookings/track/BKG-261218-AAAAAA')
    expect(getToken('BKG-261218-AAAAAA')).toBe('tok_from_email_123456789')
  })

  it('asks for a new link when the link is not valid', async () => {
    mockGet(api, { '/bookings/trips/TRP-261218-ABCDEF': apiError(404, 'Trip not found') })
    renderAt('/trips/TRP-261218-ABCDEF?t=bad_token_123456789012', <Route path="/trips/:referenceNo" element={<TripTrackPage />} />)
    expect(await screen.findByText(/This link is not valid any more/)).toBeInTheDocument()
  })
})

describe('Private tours in a trip', () => {
  const both = { ...tourDetail, offersJoiners: true, offersPrivate: true, privatePrice: '4000.00' }

  it('keeps the private choice and price, and sends it', async () => {
    mockGet(api, { [`/tours/${SLUG}`]: { data: both } })
    const user = userEvent.setup()
    addToTrip(tripItemFrom(both, sched(3), 2, 'PRIVATE'))
    api.post.mockResolvedValue({ status: 201, data: { success: true, data: { trip: { referenceNo: 'TRP-261218-ABCDEF', totalAmount: '8000.00', bookings: [trackedBooking()] }, guestAccessToken: 'tok_'.padEnd(43, 'z') } } })
    openTrip()
    expect(await screen.findByTestId('trip-total')).toHaveTextContent('₱8,000')
    expect(screen.getByText('Private tour')).toBeInTheDocument()
    await fillLead(user)
    await user.click(screen.getByRole('button', { name: /Send 1 reservation/ }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    expect(api.post.mock.calls[0][1].items).toEqual([{ scheduleId: 3, numTravelers: 2, tourType: 'PRIVATE' }])
  })

  it('counts a private van once for the whole group, not per passenger', async () => {
    const van = { ...both, kind: 'VAN', privatePrice: '8000.00' }
    mockGet(api, { [`/tours/${SLUG}`]: { data: van } })
    addToTrip(tripItemFrom(van, sched(3), 5, 'PRIVATE'))
    openTrip()
    expect(await screen.findByTestId('trip-total')).toHaveTextContent('₱8,000')
    expect(screen.getByText('Private van (the whole van)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: van.title })).toHaveAttribute('href', `/vans/${SLUG}`)
  })

  it('flags a private tour that is no longer offered as private', async () => {
    addToTrip(tripItemFrom(both, sched(3), 2, 'PRIVATE'))
    openTrip() // the fresh tour (default fixture) offers joiners only
    expect(await screen.findByRole('alert')).toHaveTextContent('no longer offered as private')
  })
})

describe('Private vehicles in a trip', () => {
  const vehicles = [{ id: 'van001', name: 'Van (up to 12)', price: '6000.00' }]
  const tour = { ...tourDetail, offersPrivate: true, privatePrice: '6000.00', privateVehicles: vehicles }

  it('shows the vehicle, charges it once and sends it', async () => {
    const user = userEvent.setup()
    mockGet(api, { [`/tours/${SLUG}`]: { data: tour } })
    api.post.mockResolvedValue({ status: 201, data: { data: { trip: { referenceNo: 'BKG-261216-TRIPAA' }, guestAccessToken: 'tok_'.padEnd(43, 'x') } } })
    addToTrip(tripItemFrom(tour, sched(4), 4, 'PRIVATE', 'van001'))
    openTrip()
    expect(await screen.findByText('Private · Van (up to 12)')).toBeInTheDocument()
    expect(screen.getByText(/Whole vehicle/)).toHaveTextContent('₱6,000')
    await fillLead(user)
    await user.click(screen.getByRole('button', { name: 'Send 1 reservation' }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(api.post.mock.calls[0][1].items[0]).toMatchObject({ tourType: 'PRIVATE', vehicleId: 'van001', numTravelers: 4 })
  }, 15000)

  it('says when the vehicle is no longer offered', async () => {
    mockGet(api, { [`/tours/${SLUG}`]: { data: { ...tour, privateVehicles: [{ id: 'other1', name: 'SUV', price: '4000.00' }] } } })
    addToTrip(tripItemFrom(tour, sched(4), 4, 'PRIVATE', 'van001'))
    openTrip()
    expect(await screen.findByText(/This vehicle is no longer offered/)).toBeInTheDocument()
  })
})
