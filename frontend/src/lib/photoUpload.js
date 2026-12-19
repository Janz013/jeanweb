import api from './api'

export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'
export const PHOTO_MAX_MB = 5

/** Returns a message for the first file that is the wrong type or too big, or null. */
export function checkPhotoFiles(files) {
  for (const f of files) {
    if (!PHOTO_ACCEPT.split(',').includes(f.type)) return `${f.name}: only JPG, PNG or WebP images are allowed`
    if (f.size > PHOTO_MAX_MB * 1024 * 1024) return `${f.name} is larger than ${PHOTO_MAX_MB} MB`
  }
  return null
}

export const photoBase = (type, id) => (type === 'tour' ? `/admin/tours/${id}` : `/admin/destinations/${id}`)

/**
 * Uploads the photos picked on a "new" form once the tour or destination exists.
 * `staged` is { cover: {file}|null, images: [{file}] }. Returns how many photos failed.
 */
export async function uploadStagedPhotos(type, id, staged) {
  const base = photoBase(type, id)
  let failed = 0
  if (staged.cover) {
    const form = new FormData()
    form.append('image', staged.cover.file)
    try {
      await api.post(`${base}/cover`, form, { timeout: 120000 })
    } catch {
      failed += 1
    }
  }
  for (let i = 0; i < staged.images.length; i += 10) {
    const batch = staged.images.slice(i, i + 10)
    const form = new FormData()
    batch.forEach((s) => form.append('images', s.file))
    try {
      await api.post(`${base}/images`, form, { timeout: 120000 })
    } catch {
      failed += batch.length
    }
  }
  return failed
}

export const stagedCount = (staged) => (staged.cover ? 1 : 0) + staged.images.length
