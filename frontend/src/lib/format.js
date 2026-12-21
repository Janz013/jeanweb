/** Display helpers. All prices are PHP; the API sends money as strings like "2500.00". */

const pesoWhole = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 })
const pesoCents = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ₱2,500 for whole amounts, ₱1,234.50 otherwise (never "₱1,234.5"). */
export function peso(value) {
  const n = Number(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return ''
  return (Number.isInteger(n) ? pesoWhole : pesoCents).format(n)
}

/** "1 reservation", "3 reservations". `many` defaults to `one` + "s". */
export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

/** "2026-12-16" → Date at local midnight (avoids the UTC off-by-one of new Date("YYYY-MM-DD")). */
export function parseYmd(ymd) {
  if (!ymd) return null
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function formatDate(ymd, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  const d = parseYmd(ymd)
  return d ? d.toLocaleDateString('en-PH', opts) : ''
}

export function formatLongDate(ymd) {
  return formatDate(ymd, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })
}

/** "07:00" → "7:00 AM" */
export function formatTime(hhmm) {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`
}

export function duration(days, nights) {
  const d = `${days} day${days === 1 ? '' : 's'}`
  if (!nights) return days === 1 ? 'Day tour' : d
  return `${d} / ${nights} night${nights === 1 ? '' : 's'}`
}

/**
 * Cloudinary delivery URL with automatic format/quality and a width cap.
 * Non-Cloudinary URLs (e.g. /brand/logo.jpg) are returned unchanged.
 */
export function imageUrl(url, width) {
  if (!url) return url
  const marker = '/image/upload/'
  if (!url.includes('res.cloudinary.com') || !url.includes(marker)) return url
  const t = ['f_auto', 'q_auto', width && `w_${width}`, 'c_limit'].filter(Boolean).join(',')
  return url.replace(marker, `${marker}${t}/`)
}

/**
 * A link that downloads an image as a PNG file instead of opening it: Cloudinary is told to send it as an attachment
 * (the browser ignores `download` on links to another site). Our own /api/uploads files download with `download`.
 */
export function downloadImageUrl(url, name = 'image', width = 1000) {
  if (!url) return url
  const marker = '/image/upload/'
  if (!url.includes('res.cloudinary.com') || !url.includes(marker)) return url
  const file = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'image'
  return url.replace(marker, `${marker}f_png,w_${width},c_limit,fl_attachment:${file}/`)
}

/** Split multi-line admin text into non-empty lines (used for travel requirements). */
export function lines(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
}

/** 1536 → "1.5 KB", 52428800 → "50 MB". */
export function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10} ${units[i]}`
}
