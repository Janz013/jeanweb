/**
 * Payment QR codes are usually uploaded as a whole app screenshot (GCash/Maya banner, account name,
 * phone status bar…). These helpers find the code in the picture and cut out a clean square of just
 * the code on white, so customers see a large, crisp QR that scans. Admin-only: jsQR is loaded on demand.
 */

const loadJsQr = () => import('jsqr').then((m) => m.default)

/** Loads a picture (a picked file's object URL, or an uploaded QR's link) for reading its pixels. */
export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    if (/^https?:/.test(src)) img.crossOrigin = 'anonymous' // Cloudinary allows it; needed to read pixels
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not open this picture'))
    img.src = src
  })
}

function pixels(img, maxSide = 1600) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  return { data: ctx.getImageData(0, 0, w, h), scale }
}

/** Keeps a square crop box { x, y, s } (picture pixels) inside the picture. */
export function clampBox(box, img) {
  const s = Math.max(24, Math.min(box.s, img.naturalWidth, img.naturalHeight))
  return { s, x: Math.min(Math.max(0, box.x), img.naturalWidth - s), y: Math.min(Math.max(0, box.y), img.naturalHeight - s) }
}

/**
 * Where the QR code is: a square around it with a small margin, or null when none is found
 * (then the admin places the box by hand).
 */
export async function findQr(img) {
  const jsQR = await loadJsQr()
  const { data, scale } = pixels(img)
  const found = jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' })
  if (!found) return null
  const pts = [found.location.topLeftCorner, found.location.topRightCorner, found.location.bottomLeftCorner, found.location.bottomRightCorner]
  const xs = pts.map((p) => p.x / scale)
  const ys = pts.map((p) => p.y / scale)
  const side = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  const margin = side * 0.025 // just past the code: app frames often sit close to it (the white border is added on output)
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2
  const s = side + margin * 2
  return clampBox({ x: cx - s / 2, y: cy - s / 2, s }, img)
}

/** A starting box when no code was found: a centred square. */
export const defaultBox = (img) => {
  const s = Math.min(img.naturalWidth, img.naturalHeight) * 0.7
  return clampBox({ x: (img.naturalWidth - s) / 2, y: (img.naturalHeight - s) / 2, s }, img)
}

/** Draws the boxed part onto a white square with a quiet-zone border (QR readers need one). */
export function renderCrop(img, box, size = 900) {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, size, size)
  const pad = Math.round(size * 0.07)
  const inner = size - pad * 2
  // Enlarging a small screenshot: keep the squares sharp instead of blurring them.
  ctx.imageSmoothingEnabled = box.s > inner
  ctx.drawImage(img, box.x, box.y, box.s, box.s, pad, pad, inner, inner)
  return c
}

/** Does the cropped square still scan? */
export async function scans(canvas) {
  const jsQR = await loadJsQr()
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return Boolean(jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' }))
}

export const toPngFile = (canvas, name = 'qr.png') =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(new File([b], name, { type: 'image/png' })) : reject(new Error('Could not save the picture'))), 'image/png'))
