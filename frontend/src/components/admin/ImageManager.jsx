import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Images, Upload, X } from 'lucide-react'
import api from '../../lib/api'
import Photo from '../ui/Photo'
import { useToast } from '../../context/toast'
import { Btn } from './ui'
import { EmptyHint, Section } from './editor'
import ImageTile from './ImageTile'
import { PHOTO_ACCEPT as ACCEPT, PHOTO_MAX_MB as MAX_MB, checkPhotoFiles as checkFiles, photoBase } from '../../lib/photoUpload'

const stage = (file) => ({ file, url: URL.createObjectURL(file) })

/**
 * Cover photo + extra photos for a tour or destination (`type` is 'tour' or 'destination').
 * Without a `parentId` (a "new" form) the photos are only kept here, in `staged`
 * ({ cover, images }), and the page uploads them once the record is created.
 */
export default function ImageManager({ type, parentId, coverImageUrl, images = [], onCoverChanged, onImagesChanged, staged, onStagedChange, id = 'photos' }) {
  const { notify } = useToast()
  const coverInput = useRef(null)
  const imagesInput = useRef(null)
  const [busy, setBusy] = useState(null)
  const pending = !parentId

  // Free the local previews when the page closes.
  const latest = useRef(staged)
  useEffect(() => {
    latest.current = staged
  })
  useEffect(
    () => () => {
      const s = latest.current
      if (!s) return
      if (s.cover) URL.revokeObjectURL(s.cover.url)
      s.images.forEach((i) => URL.revokeObjectURL(i.url))
    },
    []
  )

  const clearInputs = () => {
    if (coverInput.current) coverInput.current.value = ''
    if (imagesInput.current) imagesInput.current.value = ''
  }

  const upload = async (kind, fileList) => {
    const files = Array.from(fileList ?? [])
    if (!files.length) return
    const problem = checkFiles(files)
    if (problem) {
      clearInputs()
      return notify(problem, 'error')
    }
    if (pending) {
      if (kind === 'cover') {
        if (staged.cover) URL.revokeObjectURL(staged.cover.url)
        onStagedChange({ ...staged, cover: stage(files[0]) })
      } else {
        const room = 30 - staged.images.length
        if (files.length > room) notify(`Only ${room} more photo(s) can be added here`, 'error')
        onStagedChange({ ...staged, images: [...staged.images, ...files.slice(0, Math.max(room, 0)).map(stage)] })
      }
      return clearInputs()
    }
    const form = new FormData()
    if (kind === 'cover') form.append('image', files[0])
    else files.slice(0, 10).forEach((f) => form.append('images', f))
    setBusy(kind)
    try {
      const res = await api.post(`${photoBase(type, parentId)}/${kind === 'cover' ? 'cover' : 'images'}`, form, { timeout: 120000 })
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
      clearInputs()
    }
  }

  const removeStaged = (i) => {
    URL.revokeObjectURL(staged.images[i].url)
    onStagedChange({ ...staged, images: staged.images.filter((_, j) => j !== i) })
  }
  const removeStagedCover = () => {
    URL.revokeObjectURL(staged.cover.url)
    onStagedChange({ ...staged, cover: null })
  }

  const count = pending ? staged.images.length : images.length
  const hasCover = pending ? Boolean(staged.cover) : Boolean(coverImageUrl)
  const addBtn = (
    <Btn variant="outline" size="sm" onClick={() => imagesInput.current?.click()} disabled={busy !== null}>
      <ImagePlus size={14} aria-hidden /> {busy === 'images' ? 'Uploading…' : 'Add photos'}
    </Btn>
  )

  return (
    <Section id={id} icon={Images} tone="sea" title="Photos" description={pending ? 'Pick them now; they upload when you press Create.' : 'Changes here are saved straight away.'}>
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Cover photo</p>
          <button
            type="button"
            onClick={() => coverInput.current?.click()}
            disabled={busy !== null}
            className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200 transition hover:ring-sea-300 focus-visible:outline-2 focus-visible:outline-sea-500"
            aria-label={hasCover ? 'Replace the cover photo' : 'Choose a cover photo'}
          >
            {pending ? (
              staged.cover ? (
                <img src={staged.cover.url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 text-slate-500">
                  <Upload size={22} aria-hidden />
                  <span className="text-sm font-semibold">Choose a cover</span>
                </span>
              )
            ) : (
              <Photo src={coverImageUrl} alt="" width={600} variant={parentId} className="h-full w-full" />
            )}
            {hasCover && (
              <span className="absolute inset-0 flex items-center justify-center bg-brand-950/50 text-sm font-semibold text-white opacity-0 transition group-hover:opacity-100">
                {busy === 'cover' ? 'Uploading…' : 'Replace cover'}
              </span>
            )}
          </button>
          <input ref={coverInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => upload('cover', e.target.files)} aria-label="Choose a cover photo" />
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn variant="outline" size="sm" onClick={() => coverInput.current?.click()} disabled={busy !== null}>
              <Upload size={14} aria-hidden /> {busy === 'cover' ? 'Uploading…' : hasCover ? 'Replace cover' : 'Upload cover'}
            </Btn>
            {pending && staged.cover && (
              <Btn variant="ghost" size="sm" onClick={removeStagedCover}>
                Remove
              </Btn>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">JPG, PNG or WebP, up to {MAX_MB} MB. Landscape photos look best.</p>
        </div>
        <div className="min-w-0">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-700">More photos ({count})</p>
            <input ref={imagesInput} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => upload('images', e.target.files)} aria-label="Choose photos to add" />
            {count > 0 && addBtn}
          </div>
          {count === 0 ? (
            <EmptyHint icon={ImagePlus} title="No extra photos yet" text="They show in the photo gallery on the website. Add up to 10 at a time." action={addBtn} />
          ) : pending ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {staged.images.map((s, i) => (
                <li key={s.url} className="group relative aspect-[4/3] overflow-hidden rounded-xl ring-1 ring-slate-200">
                  <img src={s.url} alt="" className="h-full w-full object-cover" />
                  <button type="button" onClick={() => removeStaged(i)} className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-brand-950/70 text-white transition hover:bg-rose-600" aria-label={`Remove photo ${i + 1}`}>
                    <X size={14} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {images.map((img) => (
                <ImageTile key={img.id} type={type} image={img} onChanged={(u) => onImagesChanged(images.map((i) => (i.id === u.id ? u : i)))} onDeleted={(d) => onImagesChanged(images.filter((i) => i.id !== d.id))} />
              ))}
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}
