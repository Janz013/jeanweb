import { useId, useRef, useState } from 'react'
import { Crop, QrCode, Trash2, Upload } from 'lucide-react'
import api from '../../lib/api'
import { PHOTO_ACCEPT, checkPhotoFiles } from '../../lib/photoUpload'
import { imageUrl } from '../../lib/format'
import { Btn } from './ui'
import QrCropper from './QrCropper'

/**
 * A payment QR code (GCash, Maya or a bank's QR Ph) for Website Settings → Payments.
 * The picked picture (often a whole app screenshot) is first cropped to just the code (QrCropper),
 * then uploaded; `onChange` gets its link (or null when removed),
 * and the admin saves the payment options as usual.
 */
export default function QrUpload({ value, onChange, label = 'QR code', hint, error }) {
  const input = useRef(null)
  const hintId = useId()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const [cropping, setCropping] = useState(null) // { src, local }

  const pick = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const bad = checkPhotoFiles([file])
    if (bad) return setProblem(bad)
    setProblem(null)
    setCropping({ src: URL.createObjectURL(file), local: true })
  }

  const closeCrop = () => {
    if (cropping?.local) URL.revokeObjectURL(cropping.src)
    setCropping(null)
  }

  const upload = async (file) => {
    closeCrop()
    setBusy(true)
    try {
      const form = new FormData()
      form.append('image', file)
      const res = await api.post('/admin/uploads', form, { timeout: 120000 })
      onChange(res.data.data.url)
    } catch (err) {
      setProblem(err.status === 503 ? 'Upload failed. Check that image hosting (Cloudinary) is set up on the server.' : err.message || 'Could not upload the QR code. Please try again.')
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
        <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200">
          {value ? <img src={imageUrl(value, 300)} alt={`${label} preview`} className="size-full object-contain" /> : <QrCode size={36} className="text-slate-300" aria-hidden />}
        </div>
        <div className="min-w-0 space-y-2">
          <p id={hintId} className="text-xs text-slate-500">
            {hint || 'Upload the QR code picture from your payment app.'} Customers see it on their reservation page and in the confirmation email.
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()} aria-describedby={hintId}>
              <Upload size={14} aria-hidden /> {busy ? 'Uploading…' : value ? 'Replace' : 'Upload QR code'}
            </Btn>
            {value && !busy && (
              <Btn variant="outline" size="sm" onClick={() => setCropping({ src: value, local: false })}>
                <Crop size={14} aria-hidden /> Crop
              </Btn>
            )}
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
      {cropping && <QrCropper src={cropping.src} label={label} onCancel={closeCrop} onDone={upload} />}
    </div>
  )
}
