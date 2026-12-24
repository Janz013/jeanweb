import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import api from '../../lib/api'
import GuestReviewsPage from './GuestReviewsPage'
import { NAV_LINKS, hasPhotoTop } from '../../lib/navigation'
import { renderAt, Route } from '../../test/renderWithRouter'
import { mockGet } from '../../test/mockApi'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const tours = [
  { slug: 'underground-river', title: 'Underground River Tour', kind: 'TOUR', count: 2 },
  { slug: 'van-el-nido', title: 'Van to El Nido', kind: 'VAN', count: 1 },
]
const review = (id, extra) => ({ id, reviewerName: `Guest ${id}`, rating: 5, title: null, comment: `Comment ${id}`, adminReply: null, createdAt: '2026-12-01T00:00:00Z', ...extra })
const renderPage = (url = '/reviews') => renderAt(url, <Route path="/reviews" element={<GuestReviewsPage />} />)
const reviewCalls = () => api.get.mock.calls.filter(([p]) => p === '/reviews').map(([, c]) => c.params)

describe('GuestReviewsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, {
      '/reviews': (params) =>
        params.tour === 'van-el-nido'
          ? { data: { reviews: [review(3, { comment: 'Smooth ride', tourPackage: { id: 2, title: 'Van to El Nido', slug: 'van-el-nido', kind: 'VAN' } })], summary: { average: 5, count: 1 }, tours }, meta: { page: 1, totalPages: 1 } }
          : params.tour === 'nobody'
            ? { data: { reviews: [], summary: { average: 0, count: 0 }, tours }, meta: { page: 1, totalPages: 1 } }
            : { data: { reviews: [review(1, { comment: 'Amazing river', adminReply: 'Thank you!' }), review(2, { rating: 4 })], summary: { average: 4.5, count: 2 }, tours }, meta: { page: 1, totalPages: 3 } },
    })
  })

  it('is in the menu and opens under the photo header', () => {
    expect(NAV_LINKS.map((l) => l.to)).toContain('/reviews')
    expect(hasPhotoTop('/reviews')).toBe(true)
  })

  it('shows the overall rating, the reviews and the tour filter', async () => {
    renderPage()
    expect(await screen.findByText('“Amazing river”')).toBeInTheDocument()
    expect(screen.getByText('4.5')).toBeInTheDocument()
    expect(screen.getByText('2 reviews')).toBeInTheDocument()
    expect(screen.getByText('Thank you!')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toHaveTextContent('Page 1 of 3')
    expect(screen.getByLabelText('Show reviews for')).toBeInTheDocument()
  })

  it('filters by the tour in the link and links to that trip', async () => {
    renderPage('/reviews?tour=van-el-nido')
    expect(await screen.findByText('“Smooth ride”')).toBeInTheDocument()
    expect(reviewCalls()).toContainEqual({ tour: 'van-el-nido' })
    expect(screen.getByRole('link', { name: 'Van to El Nido' })).toHaveAttribute('href', '/vans/van-el-nido')
  })

  it('says so when there are no reviews', async () => {
    renderPage('/reviews?tour=nobody')
    expect(await screen.findByText('No reviews yet')).toBeInTheDocument()
  })
})
