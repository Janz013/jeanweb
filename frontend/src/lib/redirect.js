/**
 * Only allow redirects to paths on this site ("/admin/reservations?status=PENDING").
 * Blocks "//evil.com", "/\\evil.com", "https://…" and anything else that could leave the site.
 */
export function safeNext(next, fallback = '/admin') {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  if (/^\/(admin\/login|login|forgot-password|reset-password)\b/.test(next)) return fallback
  return next
}

export const LOGIN_PATH = '/admin/login'

export function loginUrl(location) {
  const next = `${location.pathname}${location.search}`
  return `${LOGIN_PATH}?next=${encodeURIComponent(next)}`
}

/** Only staff and admins have accounts; they land on the dashboard. */
export function homeFor() {
  return '/admin'
}
