import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import api from '../../lib/api'
import Photo from '../ui/Photo'
import { useToast } from '../../context/toast'
import { useConfirm } from '../../context/confirm'

/**
 * One gallery image with its alt text, caption and "show in gallery" switch. Text saves when the
 * field loses focus; nothing is sent if it did not change.
 */
export default function ImageTile({ type, image, label, onChanged, onDeleted }) {
  const confirm = useConfirm()
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const save = async (patch) => {
    const changed = Object.entries(patch).some(([k, v]) => (image[k] ?? '') !== v)
    if (!changed) return
    try {
      const res = await api.patch(`/admin/images/${type}/${image.id}`, patch)
      onChanged?.({ ...image, ...res.data.data })
      notify('Photo updated')
    } catch (err) {
      notify(err.message, 'error')
    }
  }
  const remove = async () => {
    if (!(await confirm({ title: 'Delete this photo?', message: 'It is removed from the website. This cannot be undone.', confirmLabel: 'Delete photo' }))) return
    setBusy(true)
    try {
      await api.delete(`/admin/images/${type}/${image.id}`)
      onDeleted?.(image)
      notify('Photo deleted')
    } catch (err) {
      notify(err.message, 'error')
      setBusy(false)
    }
  }
  const field = 'w-full rounded-md border border-slate-200 px-2 py-1 text-xs outline-none focus:border-sea-400'
  return (
    <figure className={`overflow-hidden rounded-xl bg-white ring-1 ring-slate-200 ${busy ? 'opacity-50' : ''}`}>
      <div className="relative aspect-[4/3] bg-slate-100">
        <Photo src={image.url} alt={image.altText || ''} width={400} className="h-full w-full" />
        <button type="button" onClick={remove} disabled={busy} className="absolute right-2 top-2 rounded-lg bg-white/90 p-1.5 text-rose-700 shadow hover:bg-white" aria-label="Delete photo">
          <Trash2 size={16} aria-hidden />
        </button>
      </div>
      <figcaption className="space-y-1.5 p-3">
        {label && <p className="truncate text-xs font-semibold text-brand-700">{label}</p>}
        <label className="block">
          <span className="sr-only">Alt text</span>
          <input className={field} placeholder="Describe the photo (alt text)" defaultValue={image.altText ?? ''} maxLength={255} onBlur={(e) => save({ altText: e.target.value.trim() })} />
        </label>
        <label className="block">
          <span className="sr-only">Caption</span>
          <input className={field} placeholder="Caption (optional)" defaultValue={image.caption ?? ''} maxLength={255} onBlur={(e) => save({ caption: e.target.value.trim() })} />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input type="checkbox" className="accent-sea-600" defaultChecked={image.showInGallery} onChange={(e) => save({ showInGallery: e.target.checked })} /> Show on the Gallery page
        </label>
      </figcaption>
    </figure>
  )
}
