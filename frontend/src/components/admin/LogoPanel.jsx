import { useRef, useState } from 'react'
import { Trash2, Upload } from 'lucide-react'
import api from '../../lib/api'
import { DEFAULT_MARK } from '../../lib/brand'
import { useToast } from '../../context/toast'
import { Btn, Panel } from './ui'

const ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_MB = 5

const SLOTS = [
  { key: 'logoUrl', label: 'Wide logo', hint: 'Shown in the top bar of the website. A logo with your name in it, wider than it is tall. Without one, the square logo and your short business name are shown.', box: 'aspect-[3/1]' },
  { key: 'logoSquareUrl', label: 'Square logo', hint: 'Shown in the staff sidebar, the footer and the About page. Square, like an app icon.', box: 'aspect-square max-w-[10rem]' },
]

/** Business logo upload (Settings → Business). Saves straight away. */
export default function LogoPanel({ value, onSaved }) {
  const { notify } = useToast()
  const inputs = useRef({})
  const [branding, setBranding] = useState(value ?? {})
  const [busy, setBusy] = useState(null)

  const save = async (key, url, message) => {
    const res = await api.put('/admin/settings/branding', { [key]: url })
    setBranding(res.data.data ?? { ...branding, [key]: url })
    notify(message)
    onSaved()
  }

  const upload = async (key, file) => {
    if (inputs.current[key]) inputs.current[key].value = ''
    if (!file) return
    if (!ACCEPT.split(',').includes(file.type) || file.size > MAX_MB * 1024 * 1024) return notify(`Use a JPG, PNG or WebP image up to ${MAX_MB} MB`, 'error')
    setBusy(key)
    try {
      const form = new FormData()
      form.append('image', file)
      const res = await api.post('/admin/uploads', form, { timeout: 120000 })
      await save(key, res.data.data.url, 'Logo updated')
    } catch (err) {
      notify(err.status === 503 || err.status === 500 ? 'Upload failed. Check that image hosting (Cloudinary) is set up on the server.' : err.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  const remove = async (key) => {
    setBusy(key)
    try {
      await save(key, null, 'Logo removed')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Panel title="Logo" className="mt-6">
      <div className="grid gap-6 md:grid-cols-2">
        {SLOTS.map((s) => {
          const url = branding?.[s.key]
          return (
            <div key={s.key}>
              <p className="text-sm font-medium text-slate-700">{s.label}</p>
              <p className="mb-3 mt-1 text-xs text-slate-500">{s.hint}</p>
              <div className={`grid place-items-center overflow-hidden rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 ${s.box}`}>
                {url ? <img src={url} alt={s.label} className="max-h-full max-w-full object-contain" /> : s.key === 'logoSquareUrl' ? <img src={DEFAULT_MARK} alt="Placeholder logo" className="h-16 w-16 opacity-60" /> : <span className="text-sm text-slate-400">No wide logo yet</span>}
              </div>
              <input ref={(el) => (inputs.current[s.key] = el)} type="file" accept={ACCEPT} className="hidden" onChange={(e) => upload(s.key, e.target.files?.[0])} aria-label={`Choose a ${s.label.toLowerCase()}`} />
              <div className="mt-3 flex gap-2">
                <Btn variant="outline" size="sm" onClick={() => inputs.current[s.key]?.click()} disabled={busy !== null}>
                  <Upload size={14} aria-hidden /> {busy === s.key ? 'Saving…' : url ? 'Replace' : 'Upload'}
                </Btn>
                {url && (
                  <Btn variant="danger" size="sm" onClick={() => remove(s.key)} disabled={busy !== null}>
                    <Trash2 size={14} aria-hidden /> Remove
                  </Btn>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </Panel>
  )
}
