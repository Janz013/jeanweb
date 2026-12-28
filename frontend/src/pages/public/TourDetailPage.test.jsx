import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import TourDetailPage from './TourDetailPage'
import { renderAt, Route } from '../../test/renderWithRouter'
import { apiError, mockGet } from '../../test/mockApi'
import { tourDetail } from '../../test/fixtures'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const renderTour = (slug = 'underground-river-tour') =>
  renderAt(
    `/tours/${slug}`,
    <>
      <Route path="/tours/:slug" element={<TourDetailPage />} />
      <Route path="/book/:slug" element={<p>Booking wizard</p>} />
    </>,
  )

// jsdom ignores CSS, so the mobile and desktop booking cards both render; test the first.
const bookingCard = () => screen.getAllByRole('group', { name: 'Number of travelers' })[0].closest('div.rounded-2xl')

describe('TourDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, { '/tours/underground-river-tour': { data: tourDetail } })
  })

  it('shows the tour content', async () => {
    renderTour()
    expect(await screen.findByRole('heading', { level: 1, name: 'Underground River Tour' })).toBeInTheDocument()
    expect(screen.getByText('Buffet Lunch')).toBeInTheDocument()
    expect(screen.getByText('Bring a valid ID.')).toBeInTheDocument()
    expect(screen.getByText('Wear clothes that can get wet.')).toBeInTheDocument()
    expect(screen.getAllByText(/Cancel online up to 1 day before/).length).toBeGreaterThan(0) // in the booking card
    // The full cancellation policy is shown in the booking form, not repeated on the tour page.
    expect(screen.queryByRole('heading', { name: 'Cancellation policy' })).not.toBeInTheDocument()
    expect(screen.queryByText(/non-refundable/)).not.toBeInTheDocument()
    expect(screen.queryByText(/guests per booking/)).not.toBeInTheDocument()
    // The title is set in an effect; wait for it instead of racing it.
    await waitFor(() => expect(document.title).toMatch(/^Underground River Tour \|/))
  })

  it('has no date picker: the date is chosen in the booking form', async () => {
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    expect(card.queryByRole('radiogroup', { name: 'Departure dates' })).not.toBeInTheDocument()
    expect(card.queryByText(/Choose a departure/)).not.toBeInTheDocument()
    expect(card.getByText('You choose the date on the next step.')).toBeInTheDocument()
    expect(card.queryByText(/seats? left|fully booked/i)).not.toBeInTheDocument()
  })

  it('continues to the booking wizard with the number of travelers', async () => {
    const user = userEvent.setup()
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    // The number is chosen here (it starts at 0), not again in the booking form.
    await user.click(card.getByRole('button', { name: 'Reserve now' }))
    expect(card.getByRole('alert')).toHaveTextContent('Please choose how many travelers first.')
    expect(screen.getByTestId('location')).toHaveTextContent('/tours/underground-river-tour')
    await user.click(card.getByRole('button', { name: 'One more traveler' }))
    await user.click(card.getByRole('button', { name: 'One more traveler' }))
    await user.click(card.getByRole('button', { name: 'Reserve now' }))
    expect(screen.getByTestId('location')).toHaveTextContent(/\/book\/underground-river-tour\?type=JOINERS&travelers=2$/)
  })

  it('shows a day tour itinerary hour by hour', async () => {
    const itinerary = [
      { dayNumber: 1, time: '07:30', title: 'Hotel pick-up', description: null, meals: null, accommodation: null },
      { dayNumber: 2, time: '12:00', title: 'Lunch in Sabang', description: null, meals: 'Lunch', accommodation: null },
    ]
    mockGet(api, { '/tours/underground-river-tour': { data: { ...tourDetail, durationDays: 1, itinerary } } })
    renderTour()
    const section = (await screen.findByRole('heading', { name: 'Itinerary' })).closest('section')
    expect(within(section).getByText('7:30 AM')).toBeInTheDocument()
    expect(within(section).getByText('12:00 PM')).toBeInTheDocument()
    expect(within(section).getByText(/Times are approximate/)).toBeInTheDocument()
    expect(within(section).queryByText(/Day \d/)).not.toBeInTheDocument()
  })

  it('shows a longer tour day by day', async () => {
    const itinerary = [{ dayNumber: 1, time: null, title: 'Arrival', description: null, meals: null, accommodation: 'Beach resort' }, { dayNumber: 2, time: null, title: 'Island hopping', description: null, meals: null, accommodation: null }]
    mockGet(api, { '/tours/underground-river-tour': { data: { ...tourDetail, durationDays: 3, durationNights: 2, itinerary } } })
    renderTour()
    const section = (await screen.findByRole('heading', { name: 'Itinerary' })).closest('section')
    expect(within(section).getByText('Day 1')).toBeInTheDocument()
    expect(within(section).getByText('Day 2')).toBeInTheDocument()
    expect(within(section).queryByText(/Times are approximate/)).not.toBeInTheDocument()
  })

  it('explains when there are no open dates', async () => {
    mockGet(api, { '/tours/underground-river-tour': { data: { ...tourDetail, schedules: [] } } })
    renderTour()
    expect((await screen.findAllByText(/No open departure dates/))[0]).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Reserve now' })[0]).toBeDisabled()
    expect(screen.getAllByRole('button', { name: /Add to my trip/ })[0]).toBeDisabled()
  })

  it('shows a not-found page for unknown tours', async () => {
    mockGet(api, { '/tours/nope': apiError(404, 'Tour not found') })
    renderTour('nope')
    expect(await screen.findByText("We couldn't find that tour")).toBeInTheDocument()
  })
})

describe('TourDetailPage: joiners or private', () => {
  const both = { ...tourDetail, offersJoiners: true, offersPrivate: true, privatePrice: '4000.00' }
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, { '/tours/underground-river-tour': { data: both } })
  })

  it('shows both types with their prices and passes the choice on', async () => {
    const user = userEvent.setup()
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    const types = card.getByRole('radiogroup', { name: 'Tour type' })
    expect(within(types).getByRole('radio', { name: /Joiners/ })).toHaveTextContent('₱2,500')
    await user.click(within(types).getByRole('radio', { name: /Private/ }))
    expect(card.getByText('₱4,000', { selector: 'p' })).toBeInTheDocument()
    await user.click(card.getByRole('button', { name: 'One more traveler' }))
    await user.click(card.getByRole('button', { name: 'Reserve now' }))
    expect(screen.getByTestId('location')).toHaveTextContent(/\/book\/underground-river-tour\?type=PRIVATE&travelers=1$/)
  })

  it('picks neither type for the guest: "from" price, and the trip needs a choice first', async () => {
    const user = userEvent.setup()
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    card.getAllByRole('radio', { name: /Joiners|Private/ }).forEach((r) => expect(r).toHaveAttribute('aria-checked', 'false'))
    expect(card.getByText('Price per person, from')).toBeInTheDocument()
    await user.click(card.getByRole('button', { name: /Add to my trip/ }))
    expect(card.getByRole('alert')).toHaveTextContent('Please choose joiners or private first.')
    // Reserve now needs the same choices; the type is asked first, right under its options.
    await user.click(card.getByRole('button', { name: 'Reserve now' }))
    expect(card.getByRole('group', { name: /Joiners or private/ })).toHaveTextContent('Please choose joiners or private first.')
    expect(screen.getByTestId('location')).toHaveTextContent('/tours/underground-river-tour')
  })

  it('explains joiners and private behind an info button', async () => {
    const user = userEvent.setup()
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    const info = card.getByRole('button', { name: 'What do joiners and private mean?' })
    expect(info).toHaveAttribute('aria-expanded', 'false')
    expect(card.queryByText(/share the van or boat/)).not.toBeInTheDocument()
    await user.click(info)
    expect(info).toHaveAttribute('aria-expanded', 'true')
    expect(card.getByText(/share the van or boat/)).toBeInTheDocument()
    expect(card.getByText(/only your group/)).toBeInTheDocument()
    await user.click(info)
    expect(card.queryByText(/share the van or boat/)).not.toBeInTheDocument()
  })

  it('says when a tour is private only', async () => {
    mockGet(api, { '/tours/underground-river-tour': { data: { ...both, offersJoiners: false } } })
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    expect(card.queryByRole('radiogroup', { name: 'Tour type' })).not.toBeInTheDocument()
    expect(card.getByText('Private tour')).toBeInTheDocument()
    expect(card.getByText('₱4,000', { selector: 'p' })).toBeInTheDocument()
  })
})

describe('TourDetailPage: van transfer', () => {
  const van = { ...tourDetail, kind: 'VAN', slug: 'pps-to-sabang', title: 'Puerto Princesa to Sabang Van', routeFrom: 'Puerto Princesa Airport', travelTime: 'About 2 hours', price: '600.00', offersJoiners: true, offersPrivate: true, privatePrice: '8000.00' }
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, { '/tours/pps-to-sabang': { data: van } })
  })

  it('prices a private van once for the whole group', async () => {
    const user = userEvent.setup()
    renderAt(
      '/vans/pps-to-sabang',
      <>
        <Route path="/vans/:slug" element={<TourDetailPage />} />
        <Route path="/book/:slug" element={<p>Booking wizard</p>} />
      </>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'Puerto Princesa to Sabang Van' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /All van transfers/ })[0]).toHaveAttribute('href', '/vans')
    const card = within(screen.getAllByRole('group', { name: 'Number of passengers' })[0].closest('div.rounded-2xl'))
    const types = card.getByRole('radiogroup', { name: 'Van type' })
    await user.click(within(types).getByRole('radio', { name: /Private van/ }))
    expect(card.getByText('Price for the whole van')).toBeInTheDocument()
    for (let i = 0; i < 5; i++) await user.click(card.getByRole('button', { name: 'One more traveler' }))
    expect(card.getByText(/5 passengers · whole van/)).toHaveTextContent('₱8,000')
    await user.click(card.getByRole('button', { name: 'Reserve now' }))
    expect(screen.getByTestId('location')).toHaveTextContent(/\/book\/pps-to-sabang\?type=PRIVATE&travelers=5$/)
  })
})

describe('TourDetailPage: private vehicles', () => {
  const vehicles = [{ id: 'sedan1', name: 'Sedan (up to 3)', price: '3500.00' }, { id: 'van001', name: 'Van (up to 12)', price: '6000.00' }]
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, { '/tours/underground-river-tour': { data: { ...tourDetail, offersJoiners: true, offersPrivate: true, privatePrice: '3500.00', privateVehicles: vehicles } } })
  })

  it('a private group picks a vehicle and pays one price for it', async () => {
    const user = userEvent.setup()
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    expect(card.queryByRole('radiogroup', { name: 'Vehicle' })).not.toBeInTheDocument()
    expect(card.getByRole('radio', { name: /Private/ })).toHaveTextContent('from ₱3,500 / vehicle')
    await user.click(card.getByRole('radio', { name: /Private/ }))
    for (let i = 0; i < 4; i++) await user.click(card.getByRole('button', { name: 'One more traveler' }))
    await user.click(card.getByRole('button', { name: 'Reserve now' }))
    expect(card.getByRole('alert')).toHaveTextContent('Please choose a vehicle for your group first.')

    await user.click(card.getByRole('radio', { name: /Van \(up to 12\)/ }))
    expect(card.queryByRole('alert')).not.toBeInTheDocument()
    expect(card.getByText(/4 travelers · whole vehicle/)).toHaveTextContent('₱6,000')
    await user.click(card.getByRole('button', { name: 'Reserve now' }))
    expect(screen.getByTestId('location')).toHaveTextContent(/\?type=PRIVATE&vehicle=van001&travelers=4$/)
  })

  it('joiners see no vehicles', async () => {
    const user = userEvent.setup()
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    await user.click(card.getByRole('radio', { name: /Joiners/ }))
    expect(card.queryByRole('radiogroup', { name: 'Vehicle' })).not.toBeInTheDocument()
  })
})
