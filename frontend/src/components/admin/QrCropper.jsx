import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Minus, Plus, ScanLine, TriangleAlert } from 'lucide-react'
import { Btn, Modal } from './ui'
import { clampBox, defaultBox, findQr, loadImage, renderCrop, scans, toPngFile } from '../../lib/qrCrop'

const VIEW = 440 // widest the picture is shown in the dialog (px)

/**
 * Cut the QR code out of an app screenshot. The box starts around the code (found automatically);
 * drag it, resize it from the corner or with the buttons/keys. The result is checked to still scan.
 * `onDone(file)` gets a square PNG of just the code on white.
 */
export default function QrCropper({ src, label, onCancel, onDone }) {
  const [img, setImg] = useState(null)
  const [box, setBox] = useState(null)
  const [found, setFound] = useState(null) // true/false once searched
  const [result, setResult] = useState({ box: null, ok: null }) // whether the code in `box` scans
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const preview = useRef(null)
  const drag = useRef(null)

  useEffect(() => {
    let live = true
    loadImage(src)
      .then(async (i) => {
        const b = await findQr(i).catch(() => null)
        if (!live) return
        setImg(i)
        setFound(Boolean(b))
        setBox(b ?? defaultBox(i))
      })
      .catch(() => live && setProblem('Could not open this picture. Try uploading it again.'))
    return () => {
      live = false
    }
  }, [src])

  // Live preview of the result, and whether it still scans.
  useEffect(() => {
    if (!img || !box) return undefined
    const out = renderCrop(img, box, 400)
    const ctx = preview.current?.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, 160, 160)
      ctx.drawImage(out, 0, 0, 160, 160)
    }
    const t = setTimeout(() => {
      scans(out)
        .then((ok) => setResult({ box, ok }))
        .catch(() => setResult({ box, ok: null }))
    }, 150)
    return () => clearTimeout(t)
  }, [img, box])

  const check = result.box !== box ? 'checking' : result.ok === true ? 'ok' : result.ok === false ? 'bad' : 'idle'
  const scale = img ? Math.min(1, VIEW / img.naturalWidth, 420 / img.naturalHeight) : 1
  const set = (b) => setBox(clampBox(b, img))
  const grow = (f) => set({ s: box.s * f, x: box.x - (box.s * (f - 1)) / 2, y: box.y - (box.s * (f - 1)) / 2 })

  // The box moves it; its corner handle (data-mode="resize") resizes it.
  const onDown = (e) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { mode: e.currentTarget.dataset.mode, x: e.clientX, y: e.clientY, box }
  }
  const move = (e) => {
    const d = drag.current
    if (!d) return
    const dx = (e.clientX - d.x) / scale
    const dy = (e.clientY - d.y) / scale
    if (d.mode === 'move') set({ ...d.box, x: d.box.x + dx, y: d.box.y + dy })
    else set({ ...d.box, s: d.box.s + Math.max(dx, dy) })
  }
  const end = () => {
    drag.current = null
  }
  const onKey = (e) => {
    const step = Math.max(2, box.s * 0.03)
    const keys = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (keys[e.key]) {
      e.preventDefault()
      set({ ...box, x: box.x + keys[e.key][0], y: box.y + keys[e.key][1] })
    } else if (e.key === '+' || e.key === '=') grow(1.05)
    else if (e.key === '-') grow(0.95)
  }

  const save = async () => {
    setSaving(true)
    try {
      onDone(await toPngFile(renderCrop(img, box)))
    } catch (err) {
      setProblem(err.message)
      setSaving(false)
    }
  }

  return (
    <Modal
      title={`Crop the ${label}`}
      size="lg"
      onClose={onCancel}
      footer={
        <>
          <Btn variant="ghost" onClick={onCancel}>
            Cancel
          </Btn>
          <Btn variant="sea" onClick={save} disabled={!box || saving}>
            {saving ? 'Saving…' : 'Use this crop'}
          </Btn>
        </>
      }
    >
      {problem ? (
        <p role="alert" className="text-sm font-medium text-rose-700">
          {problem}
        </p>
      ) : !img || !box ? (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <ScanLine size={16} className="animate-pulse" aria-hidden /> Looking for the QR code…
        </p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {found ? 'We found the QR code and framed it. ' : 'We could not find the QR code by ourselves: move the box over it. '}
            Drag the box to move it and the corner to resize it. Customers see only what is inside the box.
          </p>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div
              className="relative mx-auto shrink-0 touch-none select-none overflow-hidden rounded-lg bg-slate-100"
              style={{ width: img.naturalWidth * scale, height: img.naturalHeight * scale }}
              onPointerMove={move}
              onPointerUp={end}
              onPointerCancel={end}
            >
              <img src={img.src} alt="" className="pointer-events-none size-full" draggable={false} />
              <div
                role="slider"
                tabIndex={0}
                aria-label="Crop box: arrow keys move it, + and − resize it"
                aria-valuenow={Math.round(box.s)}
                onKeyDown={onKey}
                data-mode="move"
                onPointerDown={onDown}
                className="absolute cursor-move outline-none ring-2 ring-white focus-visible:ring-sea-400"
                style={{ left: box.x * scale, top: box.y * scale, width: box.s * scale, height: box.s * scale, boxShadow: '0 0 0 9999px rgba(15,23,42,0.55)' }}
              >
                <span data-mode="resize" onPointerDown={onDown} className="absolute -bottom-2 -right-2 size-5 cursor-nwse-resize rounded-full border-2 border-white bg-sea-500 shadow" aria-hidden />
              </div>
            </div>
            <div className="mx-auto w-40 shrink-0 text-center sm:mx-0">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">Customers see</p>
              <canvas ref={preview} width={160} height={160} className="size-40 rounded-lg bg-white ring-1 ring-slate-200" aria-label="Preview of the cropped QR code" />
              <p className="mt-2 flex items-start justify-center gap-1 text-xs" role="status">
                {check === 'ok' && (
                  <span className="flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 size={14} aria-hidden /> Scans correctly
                  </span>
                )}
                {check === 'bad' && (
                  <span className="flex items-start gap-1 text-left font-medium text-amber-700">
                    <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden /> Can't read a QR code here. Fit the whole code in the box.
                  </span>
                )}
                {check === 'checking' && <span className="text-slate-500">Checking…</span>}
              </p>
              <div className="mt-2 flex justify-center gap-2">
                <Btn variant="outline" size="sm" onClick={() => grow(0.92)} aria-label="Smaller box">
                  <Minus size={14} aria-hidden />
                </Btn>
                <Btn variant="outline" size="sm" onClick={() => grow(1.08)} aria-label="Bigger box">
                  <Plus size={14} aria-hidden />
                </Btn>
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
