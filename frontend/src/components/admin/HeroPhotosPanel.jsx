import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from 'lucide-react'
import api from '../../lib/api'
import { imageUrl } from '../../lib/format'
import { useToast } from '../../context/toast'
import { DEFAULT_HERO_PHOTOS } from '../../lib/heroPhotos'
import { Btn, Panel } from './ui'
import { useConfirm } from '../../context/confirm'

const ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_MB = 5
const MAX_PHOTOS = 8

/**
 * The photos that slowly zoom and fade beside the home page heading. Until staff add their own, the
 * built-in Palawan photos are shown (and previewed here). Changes save straight away.
 */
export default function HeroPhotosPanel({ value, onSaved }) {
  const confirm = useConfirm()
  const { notify } = useToast()
  const input = useRef(null)
  const [photos, setPhotos] = useState(() => (value?.heroBackgrounds ?? []).filter((u) => typeof u === 'string'))
  const [busy, setBusy] = useState(false)

  const save = async (next, message) => {
    setBusy(true)
    try {
      await api.put('/admin/settings/homepage', { heroBackgrounds: next })
      setPhotos(next)
      notify(message)
      onSaved()
    } catch (err) {
      notify(err.message || 'Could not save', 'error')
    } finally {
      setBusy(false)
    }
  }

  const add = async (fileList) => {
    const files = Array.from(fileList ?? []).slice(0, MAX_PHOTOS - photos.length)
    if (input.current) input.current.value = ''
    if (!files.length) return
    const bad = files.find((f) => !ACCEPT.split(',').includes(f.type) || f.size > MAX_MB * 1024 * 1024)
    if (bad) return notify(`${bad.name}: use a JPG, PNG or WebP photo up to ${MAX_MB} MB`, 'error')
    setBusy(true)
    const urls = []
    try {
      for (const f of files) {
        const form = new FormData()
        form.append('image', f)
        const res = await api.post('/admin/uploads', form, { timeout: 120000 })
        urls.push(res.data.data.url)
      }
    } catch (err) {
      setBusy(false)
      if (!urls.length) return notify(err.status === 503 || err.status === 500 ? 'Upload failed. Check that image hosting (Cloudinary) is set up on the server.' : err.message, 'error')
      notify(`Only ${urls.length} of ${files.length} photo(s) uploaded`, 'error')
    }
    await save([...photos, ...urls], `${urls.length} photo(s) added`)
  }

  const move = (i, by) => {
    const next = [...photos]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    save(next, 'Order saved')
  }
  const remove = async (i) => {
    if (!(await confirm({ title: 'Remove this photo?', message: 'It is taken off the home page background. The photo itself stays in your uploads.', confirmLabel: 'Remove photo' }))) return
    save(photos.filter((_, j) => j !== i), 'Photo removed')
  }

  const shown = photos.length ? photos : DEFAULT_HERO_PHOTOS
  return (
    <Panel
      title="Website photos"
      className="mt-6"
      actions={
        <>
          <input ref={input} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => add(e.target.files)} aria-label="Choose background photos" />
          <Btn variant="outline" size="sm" onClick={() => input.current?.click()} disabled={busy || photos.length >= MAX_PHOTOS}>
            <ImagePlus size={14} aria-hidden /> {busy ? 'Saving…' : 'Add photos'}
          </Btn>
        </>
      }
    >
      <p className="mb-4 text-sm text-slate-600">
        These photos slowly zoom and fade, one after another, in the arched frame beside the heading on the home page. They also appear in the banners at the top of the other pages (Tours, Destinations, About and so on). Use photos at least 1600 pixels across with the subject near the middle: the home page shows a tall crop. Up to {MAX_PHOTOS}.
        {!photos.length && ' You have not added any yet, so the built-in Palawan photos below are shown.'}
      </p>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {shown.map((src, i) => (
          <li key={src} className="overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
            <div className="relative aspect-[16/10] bg-slate-100">
              <img src={imageUrl(src, 500)} alt={`Background photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
              <span className="absolute left-2 top-2 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-xs font-semibold text-white">{i + 1}</span>
              {!photos.length && <span className="absolute right-2 top-2 rounded-md bg-white/90 px-1.5 py-0.5 text-xs font-medium text-slate-700">Built-in</span>}
            </div>
            {photos.length > 0 && (
              <div className="flex items-center justify-between gap-1 p-2">
                <div className="flex gap-1">
                  <Btn variant="ghost" size="sm" onClick={() => move(i, -1)} disabled={busy || i === 0} aria-label={`Move photo ${i + 1} earlier`}>
                    <ArrowLeft size={14} aria-hidden />
                  </Btn>
                  <Btn variant="ghost" size="sm" onClick={() => move(i, 1)} disabled={busy || i === photos.length - 1} aria-label={`Move photo ${i + 1} later`}>
                    <ArrowRight size={14} aria-hidden />
                  </Btn>
                </div>
                <Btn variant="danger" size="sm" onClick={() => remove(i)} disabled={busy} aria-label={`Remove photo ${i + 1}`}>
                  <Trash2 size={14} aria-hidden /> Remove
                </Btn>
              </div>
            )}
          </li>
        ))}
      </ol>
    </Panel>
  )
}
