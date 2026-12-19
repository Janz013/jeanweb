/** Display-only prices in other currencies, from the rates the agency enters in Settings (1 unit = N pesos). */
export const CURRENCIES = {
  USD: { symbol: 'US$', name: 'US dollar' },
  EUR: { symbol: '€', name: 'Euro' },
  GBP: { symbol: '£', name: 'British pound' },
  AUD: { symbol: 'A$', name: 'Australian dollar' },
  CAD: { symbol: 'C$', name: 'Canadian dollar' },
  SGD: { symbol: 'S$', name: 'Singapore dollar' },
  JPY: { symbol: '¥', name: 'Japanese yen' },
  KRW: { symbol: '₩', name: 'Korean won' },
  CNY: { symbol: 'CN¥', name: 'Chinese yuan' },
  HKD: { symbol: 'HK$', name: 'Hong Kong dollar' },
  AED: { symbol: 'AED ', name: 'UAE dirham' },
  CHF: { symbol: 'CHF ', name: 'Swiss franc' },
  NZD: { symbol: 'NZ$', name: 'New Zealand dollar' },
}

/** [{ code, label: 'US$43' }] for a peso amount; empty when no rates are set. */
export function approxPrices(pesos, rates) {
  const amount = Number(pesos)
  if (!(amount > 0) || !Array.isArray(rates)) return []
  return rates
    .filter((r) => CURRENCIES[r.code] && Number(r.rate) > 0)
    .map((r) => {
      const v = amount / Number(r.rate)
      const rounded = v >= 100 ? Math.round(v) : Math.round(v * 10) / 10
      return { code: r.code, label: `${CURRENCIES[r.code].symbol}${rounded.toLocaleString('en-US')}` }
    })
}
