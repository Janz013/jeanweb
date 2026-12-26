/** Helpers for the inquiry inbox (messenger-style). */
const TZ = 'Asia/Manila'

/** Up to two initials for the round avatar. */
export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'

const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d)

/** Short time for the list: "3:15 PM" today, "Dec 20" this year, else "Dec 20, 2025". */
export function shortWhen(iso, now = new Date()) {
  const d = new Date(iso)
  if (ymd(d) === ymd(now)) return d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: TZ })
  const sameYear = ymd(d).slice(0, 4) === ymd(now).slice(0, 4)
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }), timeZone: TZ })
}

/** Time under a message bubble: "3:15 PM". */
export const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: TZ })

/** The day divider in the conversation: "Today", "Yesterday" or "Mon, Dec 16, 2026". */
export function dayLabel(iso, now = new Date()) {
  const d = new Date(iso)
  if (ymd(d) === ymd(now)) return 'Today'
  if (ymd(d) === ymd(new Date(now.getTime() - 86400000))) return 'Yesterday'
  return d.toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: TZ })
}

export const dayKey = (iso) => ymd(new Date(iso))

/**
 * The conversation, oldest first: the customer's message, then every reply staff emailed.
 * Older data without the replies list still shows its last reply.
 */
export function threadOf(i) {
  const replies = i.replies ?? (i.response ? [{ id: 'last', body: i.response, createdAt: i.respondedAt ?? i.updatedAt ?? i.createdAt, sentBy: null }] : [])
  return [{ id: 'customer', from: 'customer', body: i.message, createdAt: i.createdAt }, ...replies.map((r) => ({ ...r, from: 'staff' }))]
}
