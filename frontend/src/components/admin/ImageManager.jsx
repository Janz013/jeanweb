import { useRef, useState } from 'react'
import { ImagePlus, Upload } from 'lucide-react'
import api from '../../lib/api'
import Photo from '../ui/Photo'
import { useToast } from '../../context/toast'
import { Btn, Panel } from './ui'
import ImageTile from './ImageTile'

const ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_MB = 5

function checkFiles(files) {
  for (const f of files) {
    if (!ACCEPT.split(',').includes(f.type)) return `${f.name}: only JPG, PNG or WebP images are allowed`
    if (f.size > MAX_MB * 1024 * 1024) return `${f.name} is larger than ${MAX_MB} MB`
  }
  return null
}

/** Cover photo + extra photos for a tour or destination (`type` is 'tour' or 'destination'). */
export default function ImageManager({ type, parentId, coverImageUrl, images, onCoverChanged, onImagesChanged }) {
  const { notify } = useToast()
  const coverInput = useRef(null)
  const imagesInput = useRef(null)
  const [busy, setBusy] = useState(null)
  const base = type === 'tour' ? `/admin/tours/${parentId}` : `/admin/destinations/${parentId}`

  const upload = async (kind, fileList) => {
    const files = Array.from(fileList ?? [])
    if (!files.length) return
    const problem = checkFiles(files)
    if (problem) return notify(problem, 'error')
    const form = new FormData()
    if (kind === 'cover') form.append('image', files[0])
    else files.slice(0, 10).forEach((f) => form.append('images', f))
    setBusy(kind)
    try {
      const res = await api.post(`${base}/${kind === 'cover' ? 'cover' : 'images'}`, form, { timeout: 120000 })
      if (kind === 'cover') {
        onCoverChanged(res.data.data.coverImageUrl)
        notify('Cover photo updated')
      } else {
        onImagesChanged([...images, ...res.data.data])
        notify(`${res.data.data.length} photo(s) added`)
      }
    } catch (err) {
      notify(err.status === 500 ? 'Upload failed. Check that image hosting (Cloudinary) is set up on the server.' : err.message, 'error')
    } finally {
      setBusy(null)
      if (coverInput.current) coverInput.current.value = ''
      if (imagesInput.current) imagesInput.current.value = ''
    }
  }

  return (
    <Panel title="Photos">
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Cover photo</p>
          <div className="aspect-[4/3] overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200">
            <Photo src={coverImageUrl} alt="" width={600} variant={parentId} className="h-full w-full" />
          </div>
          <input ref={coverInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => upload('cover', e.target.files)} aria-label="Choose a cover photo" />
          <Btn variant="outline" size="sm" className="mt-3" onClick={() => coverInput.current?.click()} disabled={busy !== null}>
            <Upload size={14} aria-hidden /> {busy === 'cover' ? 'Uploading…' : coverImageUrl ? 'Replace cover' : 'Upload cover'}
          </Btn>
          <p className="mt-2 text-xs text-slate-500">JPG, PNG or WebP, up to {MAX_MB} MB. Landscape photos look best.</p>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700">More photos ({images.length})</p>
            <input ref={imagesInput} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => upload('images', e.target.files)} aria-label="Choose photos to add" />
            <Btn variant="outline" size="sm" onClick={() => imagesInput.current?.click()} disabled={busy !== null}>
              <ImagePlus size={14} aria-hidden /> {busy === 'images' ? 'Uploading…' : 'Add photos'}
            </Btn>
          </div>
          {images.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No photos yet. Add up to 10 at a time.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {images.map((img) => (
                <ImageTile key={img.id} type={type} image={img} onChanged={(u) => onImagesChanged(images.map((i) => (i.id === u.id ? u : i)))} onDeleted={(d) => onImagesChanged(images.filter((i) => i.id !== d.id))} />
              ))}
            </div>
          )}
        </div>
      </div>
    </Panel>
  )
}
