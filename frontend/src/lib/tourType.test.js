import { describe, expect, it } from 'vitest'
import { packagePath, priceUnit, totalFor, tourTypeLabel } from './tourType'

const van = { kind: 'VAN', slug: 'pps-to-el-nido', price: '600.00', privatePrice: '8000.00', offersPrivate: true }
const tour = { kind: 'TOUR', slug: 'island-hopping', price: '1500.00', privatePrice: '3000.00', offersPrivate: true }

describe('van transfers', () => {
  it('prices a private van once for the whole van, and a shared van per person', () => {
    expect(totalFor(van, null, 'PRIVATE', 5)).toBe(8000)
    expect(totalFor(van, null, 'JOINERS', 3)).toBe(1800)
    expect(priceUnit(van, 'PRIVATE')).toBe('van')
    expect(priceUnit(van, 'JOINERS')).toBe('person')
  })
  it('still prices a private tour per person', () => {
    expect(totalFor(tour, null, 'PRIVATE', 2)).toBe(6000)
    expect(priceUnit(tour, 'PRIVATE')).toBe('person')
  })
  it('links to the right page and uses van words', () => {
    expect(packagePath(van)).toBe('/vans/pps-to-el-nido')
    expect(packagePath(tour)).toBe('/tours/island-hopping')
    expect(packagePath({ slug: 'old-item' })).toBe('/tours/old-item')
    expect(tourTypeLabel('PRIVATE', { long: true, van: true })).toBe('Private van (the whole van)')
    expect(tourTypeLabel('JOINERS', { van: true })).toBe('Shared van')
    expect(tourTypeLabel('JOINERS')).toBe('Joiners')
  })
})
