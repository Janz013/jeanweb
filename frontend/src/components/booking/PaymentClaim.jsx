import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { BadgeCheck, Clock3, ImagePlus, X } from 'lucide-react'
import api from '../../lib/api'
import { Field, FormAlert } from '../ui/Form'
import { inputCls } from '../ui/inputCls'
import { applyServerErrors } from '../../lib/formErrors'
import { peso } from '../../lib/format'

const when = (iso) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_MB = 5

/**
 * "I've paid": after paying on Wise, GCash or by bank, the customer enters the payment reference and/or
 * attaches a screenshot of the payment, so staff can match it and record it. The screenshot is kept privately
 * (only our staff can open it) and deleted once the payment is recorded. Nothing is charged here.
 */
export default function PaymentClaim({ booking, token, onChanged }) {
  const [open, setOpen] = useState(false)
  // The chosen screenshot and a local address for its preview (released when it changes).
  const [picked, setPicked] = useState(null) // { file, url }
  const [fileError, setFileError] = useState(null)
  useEffect(() => () => picked && URL.revokeObjectURL(picked.url), [picked])
  const file = picked?.file ?? null
  const preview = picked?.url ?? null
  const setFile = (f) => setPicked(f ? { file: f, url: URL.createObjectURL(f) } : null)
  // Paid online: the 50% deposit, once we accepted the reservation. The rest is paid in person.
  const balance = Number(booking.depositDue ?? 0)
  const { register, handleSubmit, setError, reset, formState } = useForm({ defaultValues: { reference: '', amount: '', note: '' } })
  const e = formState.errors
  if (booking.status !== 'PENDING' || !booking.acceptedAt || !(balance > 0)) return null
  const claim = booking.paymentClaim
  // A screenshot already sent counts too when only the details are changed.
  const hasScreenshot = Boolean(file || claim?.hasProof)

  const choose = (f) => {
    setFileError(null)
    if (!f) return
    if (!IMAGE_TYPES.includes(f.type)) return setFileError('Choose a JPG, PNG or WebP image')
    if (f.size > MAX_MB * 1024 * 1024) return setFileError(`The image is larger than ${MAX_MB} MB. Try a smaller screenshot.`)
    setFile(f)
  }
  const submit = async (v) => {
    try {
      const fields = { ...(v.reference.trim() && { reference: v.reference.trim() }), ...(v.amount && { amount: Number(v.amount) }), ...(v.note.trim() && { note: v.note.trim() }) }
      let body = fields
      if (file) {
        body = new FormData()
        for (const [k, val] of Object.entries(fields)) body.append(k, String(val))
        body.append('proof', file)
      }
      // Sending a screenshot from a phone on a slow connection can take a while.
      const res = await api.post(`/bookings/track/${encodeURIComponent(booking.referenceNo)}/payment-claim`, body, { headers: { 'X-Booking-Token': token }, timeout: 90000 })
      setOpen(false)
      setFile(null)
      onChanged(res.data.data, res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['reference', 'amount', 'note'])
    }
  }
  const start = () => {
    reset({ reference: claim?.reference ?? '', amount: claim?.amount ?? '', note: claim?.note ?? '' })
    setFile(null)
    setFileError(null)
    setOpen(true)
  }

  return (
    <section className="rounded-2xl bg-white px-4 py-5 ring-1 ring-slate-200 sm:p-6">
      <h2 className="mb-2 flex items-center gap-2 text-lg font-bold">
        <BadgeCheck size={20} className="text-sea-600" aria-hidden /> Already paid?
      </h2>
      {claim && !open ? (
        <div className="rounded-xl bg-sea-50 p-3 text-sm text-sea-900 ring-1 ring-sea-200 sm:p-4" role="status">
          <p className="flex items-center gap-2 font-semibold">
            <Clock3 size={16} aria-hidden /> We are checking your payment
          </p>
          <p className="mt-1">
            {[claim.reference && <>Reference <strong>{claim.reference}</strong></>, claim.amount && peso(claim.amount), claim.hasProof && 'screenshot sent', `sent ${when(claim.claimedAt)}`]
              .filter(Boolean)
              .map((part, i) => (
                <span key={i}>
                  {i > 0 && ' · '}
                  {part}
                </span>
              ))}
          </p>
          <p className="mt-1 text-sea-800">You will get an email once our team records it.</p>
          <button type="button" onClick={start} className="mt-2 text-xs font-semibold text-sea-700 underline">
            Change these details
          </button>
        </div>
      ) : !open ? (
        <>
          <p className="text-sm text-slate-600">If you paid by Wise, GCash, Maya or bank transfer, send us the payment reference or a screenshot of the payment so we can match it quickly.</p>
          <button type="button" onClick={start} className="mt-4 rounded-lg bg-sea-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-sea-700">
            I’ve paid
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-3">
          <FormAlert>{e.root?.message}</FormAlert>
          <Field label="Payment reference or transaction number" htmlFor="pc-ref" optional={hasScreenshot} error={e.reference?.message} hint="From your Wise, GCash, Maya or bank receipt.">
            <input
              id="pc-ref"
              autoFocus
              className={inputCls(e.reference)}
              {...register('reference', { validate: (val) => hasScreenshot || val.trim().length > 0 || 'Enter the reference, or add a screenshot below', maxLength: { value: 120, message: 'Use 120 characters or fewer' } })}
            />
          </Field>
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">
              Screenshot of your payment <span className="font-normal text-slate-400">(optional)</span>
            </p>
            {file ? (
              <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-2">
                {preview && <img src={preview} alt="Your payment screenshot" className="h-16 w-16 shrink-0 rounded object-cover" />}
                <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{file.name}</span>
                <button type="button" onClick={() => setFile(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700" aria-label="Remove the screenshot">
                  <X size={16} aria-hidden />
                </button>
              </div>
            ) : (
              <label htmlFor="pc-proof" className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm font-semibold text-sea-700 hover:border-sea-400 hover:bg-sea-50 focus-within:ring-2 focus-within:ring-sea-200">
                <ImagePlus size={18} aria-hidden /> {claim?.hasProof ? 'Send a new screenshot' : 'Add a screenshot'}
                <input id="pc-proof" type="file" accept={IMAGE_TYPES.join(',')} className="sr-only" onChange={(ev) => choose(ev.target.files?.[0])} />
              </label>
            )}
            {fileError ? (
              <p className="mt-1 text-sm text-rose-700" role="alert">
                {fileError}
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">JPG, PNG or WebP, up to {MAX_MB} MB. Only our team can see it, and it is deleted once your payment is recorded.</p>
            )}
          </div>
          <Field label="Amount paid (₱)" htmlFor="pc-amount" optional error={e.amount?.message} hint={`Deposit: ${peso(balance)}`}>
            <input id="pc-amount" type="number" min="1" step="0.01" inputMode="decimal" className={inputCls(e.amount)} {...register('amount', { min: { value: 0.01, message: 'Enter the amount you paid' }, max: { value: balance, message: `At most ${peso(balance)}` } })} />
          </Field>
          <Field label="Note" htmlFor="pc-note" optional error={e.note?.message}>
            <input id="pc-note" className={inputCls(e.note)} placeholder="e.g. Paid in EUR from Germany" {...register('note', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={formState.isSubmitting} className="rounded-lg bg-sea-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-700 disabled:opacity-60">
              {formState.isSubmitting ? 'Sending…' : 'Send to our team'}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
