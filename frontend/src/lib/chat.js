/** International digits for a phone number; Philippine 09xx numbers become 639xx. */
export function intlDigits(phone) {
  const d = String(phone ?? '').replace(/\D/g, '')
  if (!d) return ''
  if (d.startsWith('09') && d.length === 11) return `63${d.slice(1)}`
  if (d.startsWith('9') && d.length === 10) return `63${d}`
  return d
}

/** Chat links from Settings → Social, in the order they are offered. */
export function chatLinks(social = {}) {
  const out = []
  if (social.messenger && /^https:\/\//i.test(social.messenger)) out.push({ id: 'messenger', label: 'Messenger', href: social.messenger })
  const wa = intlDigits(social.whatsapp)
  // WhatsApp's own api.whatsapp.com address: some networks block the wa.me short link.
  if (wa) out.push({ id: 'whatsapp', label: 'WhatsApp', href: `https://api.whatsapp.com/send?phone=${wa}` })
  const vb = intlDigits(social.viber)
  if (vb) out.push({ id: 'viber', label: 'Viber', href: `viber://chat?number=%2B${vb}` })
  return out
}
