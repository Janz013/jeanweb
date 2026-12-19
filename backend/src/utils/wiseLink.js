/**
 * Wise "open payment links" (https://wise.com/pay/...). The customer pays on Wise's own site;
 * this website never handles the money. Staff record the payment by hand once it arrives.
 */
const WISE_LINK = /^https:\/\/wise\.com\/pay\/[A-Za-z0-9/_.-]{1,200}$/;

const isWiseLink = (url) => typeof url === 'string' && WISE_LINK.test(url);

/** The link with the amount (in PHP) and the reservation reference filled in. */
function wisePayUrl(link, { amount, reference, prefillAmount = true }) {
  if (!isWiseLink(link)) return null;
  const q = new URLSearchParams();
  if (prefillAmount && Number(amount) > 0) {
    q.set('amount', Number(amount).toFixed(2));
    q.set('currency', 'PHP');
  }
  if (reference) q.set('description', reference);
  const s = q.toString();
  return s ? `${link}?${s}` : link;
}

/** The Wise option from the payment_instructions setting, if it has a usable link. */
const wiseOption = (pi) => (pi?.options ?? []).find((o) => o?.method === 'WISE' && isWiseLink(o.paymentLink)) ?? null;

module.exports = { isWiseLink, wisePayUrl, wiseOption };
