import { describe, expect, it } from 'vitest'
import { approxPrices } from './currency'

describe('approxPrices', () => {
  it('converts pesos with the agency rates', () => {
    expect(approxPrices('2500.00', [{ code: 'USD', rate: 58 }, { code: 'EUR', rate: 63 }])).toEqual([
      { code: 'USD', label: 'US$43.1' },
      { code: 'EUR', label: '€39.7' },
    ])
    expect(approxPrices(108000, [{ code: 'USD', rate: 58 }])[0].label).toBe('US$1,862')
  })
  it('is empty without rates or with bad ones', () => {
    expect(approxPrices(2500, undefined)).toEqual([])
    expect(approxPrices(2500, [{ code: 'XXX', rate: 1 }, { code: 'USD', rate: 0 }])).toEqual([])
  })
})
