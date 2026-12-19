/**
 * The private tracking token arrives in the emailed link (?t=...). We keep it in sessionStorage
 * for this tab and remove it from the address bar, so it is not left in browser history,
 * screenshots or shared links.
 */
const key = (ref) => `booking-token:${String(ref).toUpperCase()}`

export function saveToken(ref, token) {
  try {
    sessionStorage.setItem(key(ref), token)
  } catch {
    /* ignore */
  }
}

export function getToken(ref) {
  try {
    return sessionStorage.getItem(key(ref))
  } catch {
    return null
  }
}

export function forgetToken(ref) {
  try {
    sessionStorage.removeItem(key(ref))
  } catch {
    /* ignore */
  }
}
