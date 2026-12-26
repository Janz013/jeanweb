import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { BadgeCheck, Clock3 } from 'lucide-react'
import api from '../../lib/api'
import { Field, FormAlert } from '../ui/Form'
import { inputCls } from '../ui/inputCls'
import { applyServerErrors } from '../../lib/formErrors'
import { peso } from '../../lib/format'

const when = (iso) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })

/**
 * "I've paid": after paying on Wise, GCash or by bank, the customer enters the payment reference so staff
 * can match it and record it. Nothing is charged here.
 */
export default function PaymentClaim({ booking, token, onChanged }) {
  const [open, setOpen] = useState(false)
  // Paid online: the 50% deposit, once we accepted the reservation. The rest is paid in person.
  const balance = Number(booking.depositDue ?? 0)
  const { register, handleSubmit, setError, reset, formState } = useForm({ defaultValues: { reference: '', amount: '', note: '' } })
  const e = formState.errors
  if (booking.status !== 'PENDING' || !booking.acceptedAt || !(balance > 0)) return null
  const claim = booking.paymentClaim

  const submit = async (v) => {
    try {
      const body = { reference: v.reference.trim(), ...(v.amount && { amount: Number(v.amount) }), ...(v.note.trim() && { note: v.note.trim() }) }
      const res = await api.post(`/bookings/track/${encodeURIComponent(booking.referenceNo)}/payment-claim`, body, { headers: { 'X-Booking-Token': token } })
      setOpen(false)
      onChanged(res.data.data, res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['reference', 'amount', 'note'])
    }
  }
  const start = () => {
    reset({ reference: claim?.reference ?? '', amount: claim?.amount ?? '', note: claim?.note ?? '' })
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
            Reference <strong>{claim.reference}</strong>
            {claim.amount && <> · {peso(claim.amount)}</>} · sent {when(claim.claimedAt)}
          </p>
          <p className="mt-1 text-sea-800">You will get an email once our team records it.</p>
          <button type="button" onClick={start} className="mt-2 text-xs font-semibold text-sea-700 underline">
            Change these details
          </button>
        </div>
      ) : !open ? (
        <>
          <p className="text-sm text-slate-600">If you paid by Wise, GCash, Maya or bank transfer, tell us the payment reference so we can match it quickly.</p>
          <button type="button" onClick={start} className="mt-4 rounded-lg bg-sea-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-sea-700">
            I’ve paid
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-3">
          <FormAlert>{e.root?.message}</FormAlert>
          <Field label="Payment reference or transaction number" htmlFor="pc-ref" error={e.reference?.message} hint="From your Wise, GCash, Maya or bank receipt.">
            <input id="pc-ref" autoFocus className={inputCls(e.reference)} {...register('reference', { required: 'Enter the reference of your payment', maxLength: { value: 120, message: 'Use 120 characters or fewer' } })} />
          </Field>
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
