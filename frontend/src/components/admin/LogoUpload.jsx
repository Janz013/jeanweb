import { useId, useRef, useState } from 'react'
import { ImageIcon, Trash2, Upload } from 'lucide-react'
import api from '../../lib/api'
import { PHOTO_ACCEPT, checkPhotoFiles } from '../../lib/photoUpload'
import { imageUrl } from '../../lib/format'
import { Btn } from './ui'

/**
 * A payment option's logo (GCash, Maya, the bank…) for Website Settings → Payments, so customers recognise it at a glance.
 * `onChange` gets the uploaded link (or null when removed); the admin saves the payment options as usual.
 */
export default function LogoUpload({ value, onChange, label = 'Logo', error }) {
  const input = useRef(null)
  const hintId = useId()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const bad = checkPhotoFiles([file])
    if (bad) return setProblem(bad)
    setProblem(null)
    setBusy(true)
    try {
      const form = new FormData()
      form.append('image', file)
      const res = await api.post('/admin/uploads', form, { timeout: 120000 })
      onChange(res.data.data.url)
    } catch (err) {
      setProblem(err.status === 503 ? 'Upload failed. Check that image hosting (Cloudinary) is set up on the server.' : err.message || 'Could not upload the logo. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const message = problem || error
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-slate-700">
        {label} <span className="font-normal text-slate-400">(optional)</span>
      </p>
      <div className="flex items-start gap-4">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 ring-1 ring-slate-200">
          {value ? <img src={imageUrl(value, 160)} alt={`${label} preview`} className="size-full object-contain" /> : <ImageIcon size={24} className="text-slate-300" aria-hidden />}
        </div>
        <div className="min-w-0 space-y-2">
          <p id={hintId} className="text-xs text-slate-500">
            A square logo works best (PNG with a clear or white background). Customers see it beside this payment option. Without one, a simple icon is shown.
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()} aria-describedby={hintId}>
              <Upload size={14} aria-hidden /> {busy ? 'Uploading…' : value ? 'Replace logo' : 'Upload logo'}
            </Btn>
            {value && !busy && (
              <Btn variant="ghost" size="sm" onClick={() => onChange(null)}>
                <Trash2 size={14} aria-hidden /> Remove
              </Btn>
            )}
          </div>
          {message && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {message}
            </p>
          )}
        </div>
      </div>
      <input ref={input} type="file" accept={PHOTO_ACCEPT} className="sr-only" tabIndex={-1} aria-label={`Choose ${label} image`} onChange={pick} />
    </div>
  )
}
