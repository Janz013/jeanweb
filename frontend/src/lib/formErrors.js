/**
 * Put API errors onto a react-hook-form form.
 * 422 field errors go next to their field; anything else becomes a form-level message.
 */
export function applyServerErrors(err, setError, fields, messages = {}) {
  const fieldErrors = (Array.isArray(err?.errors) ? err.errors : []).filter((e) => fields.includes(e.field))
  for (const e of fieldErrors) setError(e.field, { type: 'server', message: e.message })
  if (fieldErrors.length && fieldErrors.length === err.errors.length) return
  const message =
    messages[err?.status] ||
    (err?.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : null) ||
    (!err?.status ? 'Could not reach the server. Check your connection and try again.' : null) ||
    err?.message ||
    'Something went wrong. Please try again.'
  setError('root', { type: 'server', message })
}

/** Mirrors the API's password rule. */
export const PASSWORD_RULES = {
  required: 'Please enter a password',
  minLength: { value: 10, message: 'Use at least 10 characters' },
  maxLength: { value: 72, message: 'Use 72 characters or fewer' },
  validate: {
    letter: (v) => /[A-Za-z]/.test(v) || 'Include at least one letter',
    number: (v) => /\d/.test(v) || 'Include at least one number',
  },
}

export const EMAIL_RULES = {
  required: 'Please enter your email',
  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Please enter a valid email' },
}

export const PHONE_PATTERN = { value: /^\+?[\d\s\-()]{7,20}$/, message: 'Please enter a valid phone number' }
