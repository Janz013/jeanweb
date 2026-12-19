import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import ToursPage from './ToursPage'
import { toApiParams } from '../../lib/tourFilters'
import { renderAt, Route } from '../../test/renderWithRouter'
import { mockGet } from '../../test/mockApi'
import { destination, tourCard } from '../../test/fixtures'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const routes = (tours = [tourCard]) => ({
  '/tours': () => ({ data: tours, meta: { page: 1, limit: 9, total: tours.length, totalPages: 1 } }),
  '/destinations': { data: [destination], meta: {} },
  '/categories': { data: [{ id: 1, name: 'Puerto Princesa Tours', slug: 'puerto-princesa-tours' }] },
})
const renderTours = (url = '/tours') => renderAt(url, <Route path="/tours" element={<ToursPage />} />)
const tourCalls = () => api.get.mock.calls.filter(([p]) => p === '/tours').map(([, c]) => c.params)

describe('toApiParams', () => {
  it('keeps valid filters and drops junk', () => {
    const sp = new URLSearchParams('q=river&destination=puerto-princesa&sort=bogus&available=yes&minPrice=-5&maxPrice=3000&page=2&extra=1')
    expect(toApiParams(sp)).toEqual({ limit: 9, q: 'river', destination: 'puerto-princesa', maxPrice: '3000', page: 2 })
  })
})

describe('ToursPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, routes())
  })

  it('lists tours from the API', async () => {
    renderTours()
    expect(await screen.findByRole('heading', { name: 'Underground River Tour' })).toBeInTheDocument()
    expect(screen.getByText('1 tour found')).toBeInTheDocument()
    expect(screen.getByText('₱2,500')).toBeInTheDocument()
  })

  it('passes URL filters to the API (e.g. from the homepage search)', async () => {
    renderTours('/tours?destination=puerto-princesa&date=2026-12-20')
    await screen.findByText('1 tour found')
    expect(tourCalls().at(-1)).toMatchObject({ destination: 'puerto-princesa', date: '2026-12-20' })
  })

  it('updates the URL and refetches when a filter changes', async () => {
    const user = userEvent.setup()
    renderTours()
    await screen.findByText('1 tour found')
    await user.selectOptions(screen.getByLabelText(/^Destination/, { selector: 'select' }), 'puerto-princesa')
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/tours?destination=puerto-princesa'))
    await waitFor(() => expect(tourCalls().at(-1)).toMatchObject({ destination: 'puerto-princesa' }))

    await user.selectOptions(screen.getByLabelText(/sort by/i, { selector: 'select' }), 'price_asc')
    await waitFor(() => expect(tourCalls().at(-1)).toMatchObject({ destination: 'puerto-princesa', sort: 'price_asc' }))
  })

  it('debounces the search box into the query', async () => {
    const user = userEvent.setup()
    renderTours()
    await screen.findByText('1 tour found')
    await user.type(screen.getByRole('searchbox'), 'river')
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/tours?q=river'), { timeout: 2000 })
    // Only one request for the whole word, not one per keystroke.
    expect(tourCalls().filter((p) => p.q).length).toBe(1)
  })

  it('shows an empty state and can clear filters', async () => {
    mockGet(api, routes([]))
    const user = userEvent.setup()
    renderTours('/tours?minPrice=99999')
    expect(await screen.findByText('No tours match your search')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Clear all filters' })[0])
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/tours$/))
  })

  it('shows an error with retry when the API fails', async () => {
    api.get.mockRejectedValue(Object.assign(new Error('Network Error'), { status: undefined }))
    renderTours()
    expect(await screen.findByRole('alert')).toHaveTextContent('Network Error')
  })
})
