/**
 * The reservation form is saved in sessionStorage (this tab only) so a refresh or an accidental
 * Back does not lose what the traveler typed. It is cleared once the reservation is submitted.
 * The Idempotency-Key lives in the draft too: if the submit response is lost and the traveler
 * presses Submit again, the server returns the same reservation instead of creating a second one.
 */
const key = (slug) => `booking-draft:${slug}`

export function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  const bytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function loadDraft(slug) {
  try {
    const raw = sessionStorage.getItem(key(slug))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveDraft(slug, draft) {
  try {
    sessionStorage.setItem(key(slug), JSON.stringify(draft))
  } catch {
    // Storage full or blocked (private mode): the form still works, it just isn't restored.
  }
}

export function clearDraft(slug) {
  try {
    sessionStorage.removeItem(key(slug))
  } catch {
    /* ignore */
  }
}
