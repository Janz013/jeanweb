import { describe, expect, it } from 'vitest'
import { render, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import TourCard from './TourCard'

const base = { id: 1, slug: 'island-hopping', title: 'Island Hopping', kind: 'TOUR', shortDescription: 'Five islands', price: '2500.00', offersJoiners: true, offersPrivate: false, privatePrice: null, durationDays: 1, durationNights: 0, coverImageUrl: null, nextDeparture: '2027-01-10' }
const prices = (tour) => {
  const { getByTestId } = render(
    <MemoryRouter>
      <TourCard tour={tour} />
    </MemoryRouter>,
  )
  return within(getByTestId('card-prices'))
}

describe('TourCard prices', () => {
  it('joiners only: the per-person price', () => {
    const p = prices(base)
    expect(p.getByText('Joiners')).toBeInTheDocument()
    expect(p.getByText(/2,500/)).toHaveTextContent('/ person')
    expect(p.queryByText('Private')).not.toBeInTheDocument()
  })

  it('joiners and private: both prices', () => {
    const p = prices({ ...base, offersPrivate: true, privatePrice: '9000.00' })
    expect(p.getByText('Joiners')).toBeInTheDocument()
    expect(p.getByText('Private')).toBeInTheDocument()
    expect(p.getByText(/9,000/)).toHaveTextContent('/ person')
  })

  it('private only: the private price, not the joiners price', () => {
    const p = prices({ ...base, offersJoiners: false, offersPrivate: true, privatePrice: '12000.00' })
    expect(p.getByText('Private')).toBeInTheDocument()
    expect(p.getByText(/12,000/)).toBeInTheDocument()
    expect(p.queryByText(/2,500/)).not.toBeInTheDocument()
    expect(p.queryByText('Joiners')).not.toBeInTheDocument()
  })

  it('a van: shared van per person, private van for the whole van', () => {
    const p = prices({ ...base, kind: 'VAN', price: '500.00', offersPrivate: true, privatePrice: '4000.00' })
    expect(p.getByText('Shared van')).toBeInTheDocument()
    expect(p.getByText(/500/, { selector: 'dd' })).toHaveTextContent('/ person')
    expect(p.getByText('Private van')).toBeInTheDocument()
    expect(p.getByText(/4,000/)).toHaveTextContent('/ van')
  })
})
