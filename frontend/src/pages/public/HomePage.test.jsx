import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import HomePage from './HomePage'
import { renderAt, Route } from '../../test/renderWithRouter'
import { mockGet } from '../../test/mockApi'
import { destination, settings, tourCard } from '../../test/fixtures'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const home = { settings, featuredDestinations: [destination], featuredTours: [tourCard], popularTours: [tourCard], testimonials: [] }

describe('HomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet(api, { '/home': { data: home } })
  })

  it('shows featured tours, destinations and the no-online-payment message', async () => {
    renderAt('/', <Route path="/" element={<HomePage />} />)
    expect(await screen.findByRole('heading', { name: 'Underground River Tour' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Puerto Princesa' })).toBeInTheDocument()
    expect(screen.getByText('From picking a date to packing a bag')).toBeInTheDocument()
    expect(screen.getByText('Licensed tour guides, boatmen and drivers')).toBeInTheDocument()
    // No testimonials yet, so that section is hidden.
    expect(screen.queryByText('Straight from our travelers')).not.toBeInTheDocument()
  })

  it('the hero button takes the visitor to all tours', async () => {
    const user = userEvent.setup()
    renderAt('/', <Route path="/" element={<HomePage />} />)
    await screen.findByRole('heading', { name: 'Underground River Tour' })
    expect(screen.queryByLabelText('Destination')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Travel date')).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /see our tours/i }))
    expect(screen.getByTestId('location')).toHaveTextContent('/tours')
  })
})
