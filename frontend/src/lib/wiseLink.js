// Mirrors backend/src/utils/wiseLink.js. The customer pays on Wise's own site; staff record it by hand.
const WISE_LINK = /^https:\/\/wise\.com\/pay\/[A-Za-z0-9/_.-]{1,200}$/

export const isWiseLink = (url) => typeof url === 'string' && WISE_LINK.test(url)

/** The agency's Wise link with the balance (PHP) and the reservation reference filled in. */
export function wisePayUrl(link, { amount, reference, prefillAmount = true }) {
  if (!isWiseLink(link)) return null
  const q = new URLSearchParams()
  if (prefillAmount && Number(amount) > 0) {
    q.set('amount', Number(amount).toFixed(2))
    q.set('currency', 'PHP')
  }
  if (reference) q.set('description', reference)
  const s = q.toString()
  return s ? `${link}?${s}` : link
}
