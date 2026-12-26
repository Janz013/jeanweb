import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { apiError, mockGet } from '../../test/mockApi'
import { adminUser, staffUser } from '../../test/fixtures'
import ReviewLinkPage from './ReviewLinkPage'
import ReviewsPage from '../admin/ReviewsPage'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const KEY = 'k3yK3yk3yK3yk3yK3yk3yA'
const TOURS = [
  { id: 1, title: 'Underground River Tour', kind: 'TOUR', destination: 'Puerto Princesa' },
  { id: 2, title: 'El Nido Transfer', kind: 'VAN', destination: 'El Nido' },
]
const open = () => renderAt(`/review/${KEY}`, <Route path="/review/:key" element={<ReviewLinkPage />} />)

describe('ReviewLinkPage (hidden review page)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lets a traveler choose a tour and send a review, then review another', async () => {
    mockGet(api, { [`/review-link/${KEY}`]: { data: { mode: 'GENERAL', tours: TOURS } } })
    api.post.mockResolvedValue({ data: { success: true, message: 'Thank you! Your review will appear once approved.' } })
    open()
    expect(await screen.findByRole('heading', { name: 'How was your tour?' })).toBeInTheDocument()
    expect(document.querySelector('meta[name="robots"]').content).toContain('noindex')

    // Nothing chosen: the form says what is missing and sends nothing.
    await userEvent.click(screen.getByRole('button', { name: 'Send review' }))
    expect(await screen.findByText('Please choose a rating')).toBeInTheDocument()
    expect(screen.getByText('Please enter your name')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('combobox', { name: 'Tour' }))
    await userEvent.click(await screen.findByRole('option', { name: 'El Nido Transfer (van transfer)' }))
    await userEvent.click(screen.getByRole('radio', { name: '4 stars' }))
    await userEvent.type(screen.getByLabelText('Your name'), 'Maria Santos')
    await userEvent.type(screen.getByLabelText(/Your review/), 'Smooth ride.')
    await userEvent.click(screen.getByRole('button', { name: 'Send review' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(`/review-link/${KEY}/reviews`, { tourPackageId: 2, rating: 4, reviewerName: 'Maria Santos', comment: 'Smooth ride.' }))
    expect(await screen.findByText('Thank you! Your review will appear once approved.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Review another tour' }))
    expect(screen.getByLabelText('Your name')).toHaveValue('')
  })

  it("a reservation's group link: the tour is known, one review per traveler", async () => {
    mockGet(api, { [`/review-link/${KEY}`]: { data: { mode: 'BOOKING', tour: { id: 1, title: 'Underground River Tour' }, travelDate: '2026-12-20', travelers: 2, reviewed: 1 } } })
    api.post.mockResolvedValue({ data: { success: true, message: 'Thank you! Your review will appear once approved.' } })
    open()
    expect(await screen.findByText('Underground River Tour')).toBeInTheDocument()
    expect(screen.getByTestId('review-count')).toHaveTextContent('1 of 2 travelers have reviewed.')
    expect(screen.queryByRole('combobox', { name: 'Tour' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: '5 stars' }))
    await userEvent.type(screen.getByLabelText('Your name'), 'Ben')
    await userEvent.click(screen.getByRole('button', { name: 'Send review' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(`/review-link/${KEY}/reviews`, { rating: 5, reviewerName: 'Ben' }))
    expect(await screen.findByText('Thank you! Your review will appear once approved.')).toBeInTheDocument()
    // That was the last traveler: no button for another review.
    expect(screen.getByTestId('review-count')).toHaveTextContent('2 of 2')
    expect(screen.queryByRole('button', { name: /another/ })).not.toBeInTheDocument()
  })

  it('when everyone has reviewed, says thank you instead of the form', async () => {
    mockGet(api, { [`/review-link/${KEY}`]: { data: { mode: 'BOOKING', tour: { id: 1, title: 'Underground River Tour' }, travelDate: '2026-12-20', travelers: 2, reviewed: 2 } } })
    open()
    expect(await screen.findByText('Everyone in your group has left a review. Thank you!')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send review' })).not.toBeInTheDocument()
  })

  it('an old or wrong link says so', async () => {
    mockGet(api, { [`/review-link/${KEY}`]: apiError(404, 'This review link no longer works. Please ask us for the new one.') })
    open()
    expect(await screen.findByText(/This review link no longer works/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send review' })).not.toBeInTheDocument()
  })
})

describe('ReviewsPage: the review link box', () => {
  beforeEach(() => vi.clearAllMocks())
  const routes = { '/admin/tours': { data: [] }, '/admin/reviews': { data: [], meta: { page: 1, totalPages: 1 } }, '/admin/review-link': { data: { key: KEY, createdAt: '2026-12-26T00:00:00Z' } } }

  it('an admin sees the link to copy and can make a new one', async () => {
    mockGet(api, routes)
    api.post.mockResolvedValue({ data: { success: true, data: { key: 'new' } } })
    renderAt('/admin/reviews', <Route path="/admin/reviews" element={<ReviewsPage />} />, { auth: fakeAuth(adminUser) })
    // Closed until the "Review link" button beside "Add testimonial" opens it.
    expect(screen.queryByRole('heading', { name: 'Review link for travelers' })).not.toBeInTheDocument()
    expect(api.get).not.toHaveBeenCalledWith('/admin/review-link', expect.anything())
    await userEvent.click(await screen.findByRole('button', { name: 'Review link' }))
    expect(await screen.findByRole('dialog', { name: 'Review link for travelers' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Review link')).toHaveValue(`${window.location.origin}/review/${KEY}`))
    // Outside the admin layout the browser's own "OK / Cancel" box asks first.
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(screen.getByRole('button', { name: /Make a new link/ }))
    expect(ask).toHaveBeenCalledWith(expect.stringContaining('The link you sent before stops working'))
    ask.mockRestore()
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/review-link/renew'))
  })

  it('staff do not see the link', async () => {
    mockGet(api, routes)
    renderAt('/admin/reviews', <Route path="/admin/reviews" element={<ReviewsPage />} />, { auth: fakeAuth(staffUser) })
    expect(await screen.findByText(/No reviews here yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Review link' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add testimonial/ })).toBeInTheDocument()
    expect(api.get).not.toHaveBeenCalledWith('/admin/review-link', expect.anything())
  })
})
