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
const bookingCard = () => screen.getAllByRole('radiogroup', { name: 'Departure dates' })[0].closest('div.rounded-2xl')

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
    expect(screen.getByText(/up to 1 day before the departure/)).toBeInTheDocument()
    expect(screen.getByText(/non-refundable/)).toBeInTheDocument()
    // The title is set in an effect; wait for it instead of racing it.
    await waitFor(() => expect(document.title).toMatch(/^Underground River Tour \|/))
  })

  it('shows every departure with its pick-up time, no seat counts, and preselects the first', async () => {
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    const radios = card.getAllByRole('radio')
    radios.forEach((r) => expect(r).toBeEnabled())
    expect(radios[0]).toHaveAttribute('aria-checked', 'true')
    expect(radios[0]).toHaveTextContent('Pick-up 7:00 AM')
    expect(card.queryByText(/seats? left|fully booked/i)).not.toBeInTheDocument()
  })

  it('continues to the booking wizard with the chosen schedule', async () => {
    const user = userEvent.setup()
    renderTour()
    await screen.findByRole('heading', { level: 1 })
    const card = within(bookingCard())
    await user.click(card.getAllByRole('radio')[2])
    await user.click(card.getByRole('button', { name: 'Reserve now' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/book/underground-river-tour?schedule=4')
  })

  it('explains when there are no open dates', async () => {
    mockGet(api, { '/tours/underground-river-tour': { data: { ...tourDetail, schedules: [] } } })
    renderTour()
    expect((await screen.findAllByText(/No open departure dates/))[0]).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Reserve now' })[0]).toBeDisabled()
  })

  it('shows a not-found page for unknown tours', async () => {
    mockGet(api, { '/tours/nope': apiError(404, 'Tour not found') })
    renderTour('nope')
    expect(await screen.findByText("We couldn't find that tour")).toBeInTheDocument()
  })
})
