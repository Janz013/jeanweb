import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import ToursPage from './ToursPage'
import { groupByDestination, toApiParams } from '../../lib/tourFilters'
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
    // No price filters: an old link with one is ignored.
    expect(toApiParams(sp)).toEqual({ limit: 100, q: 'river', destination: 'puerto-princesa', page: 2 })
  })
})

describe('groupByDestination', () => {
  const pp = { name: 'Puerto Princesa', slug: 'puerto-princesa' }
  const en = { name: 'El Nido', slug: 'el-nido' }
  it('groups by destination in the destination list order, keeping tour order, with no-destination tours last', () => {
    const tours = [
      { id: 1, destination: pp },
      { id: 2, destination: null },
      { id: 3, destination: en },
      { id: 4, destination: pp },
    ]
    const groups = groupByDestination(tours, [en, pp])
    expect(groups.map((g) => [g.destination?.slug ?? null, g.tours.map((t) => t.id)])).toEqual([
      ['el-nido', [3]],
      ['puerto-princesa', [1, 4]],
      [null, [2]],
    ])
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
    // No price filters.
    expect(screen.queryByLabelText(/Maximum price/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Minimum price/)).not.toBeInTheDocument()
  })

  it('shows tours under a heading for each destination', async () => {
    const elNido = { id: 2, name: 'El Nido', slug: 'el-nido' }
    mockGet(api, {
      ...routes([tourCard, { ...tourCard, id: 99, slug: 'tour-a', title: 'El Nido Tour A', destination: elNido }]),
      '/destinations': { data: [{ ...destination, id: 2, name: 'El Nido', slug: 'el-nido' }, destination], meta: {} },
    })
    renderTours()
    const headings = await screen.findAllByRole('heading', { level: 2 })
    expect(headings.map((h) => h.textContent)).toEqual(['El Nido(1 tour)', 'Puerto Princesa(1 tour)'])
    const elNidoSection = screen.getByRole('region', { name: 'El Nido tours' }) // the destination's carousel
    expect(elNidoSection).toHaveTextContent('El Nido Tour A')
    expect(elNidoSection).not.toHaveTextContent('Underground River Tour')
    expect(screen.getByRole('link', { name: /About Puerto Princesa/ })).toHaveAttribute('href', '/destinations/puerto-princesa')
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
    renderTours('/tours?date=2027-01-05')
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

describe('ToursPage: van transfers', () => {
  const vanCard = { ...tourCard, id: 50, kind: 'VAN', slug: 'pps-to-sabang', title: 'Puerto Princesa to Sabang Van', routeFrom: 'Puerto Princesa Airport', travelTime: 'About 2 hours', category: null }
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, routes([vanCard]))
  })

  it('asks the API for vans only and shows the route and travel time', async () => {
    renderAt('/vans', <Route path="/vans" element={<ToursPage kind="VAN" />} />)
    expect(await screen.findByRole('heading', { name: 'Puerto Princesa to Sabang Van' })).toBeInTheDocument()
    expect(tourCalls()[0]).toMatchObject({ kind: 'VAN' })
    expect(screen.getByText('1 van transfer found')).toBeInTheDocument()
    expect(screen.getByText(/Puerto Princesa Airport →/)).toBeInTheDocument()
    expect(screen.getByText('About 2 hours')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: /To Puerto Princesa/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Puerto Princesa to Sabang Van|View trip/ })[0]).toHaveAttribute('href', '/vans/pps-to-sabang')
    expect(api.get.mock.calls.some(([p]) => p === '/categories')).toBe(false)
    expect(screen.queryByLabelText(/Maximum price/)).not.toBeInTheDocument()
  })

  it('leaves vans out of the tours page request', async () => {
    mockGet(api, routes())
    renderTours()
    await screen.findByText('1 tour found')
    expect(tourCalls()[0].kind).toBeUndefined()
  })
})

