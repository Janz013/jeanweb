import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ArrowRightLeft, BadgeCheck, Ban, Clock3, MessageSquareWarning } from 'lucide-react'
import api from '../../lib/api'
import { useToast } from '../../context/toast'
import { Btn, Modal, Panel } from './ui'
import { Field, FormAlert } from '../ui/Form'
import { inputCls } from '../ui/inputCls'
import { applyServerErrors } from '../../lib/formErrors'
import { formatTime, peso } from '../../lib/format'

const when = (iso) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })

/** The customer said "I've paid": record it (pre-filled) or clear the note. */
export function PaymentClaimBanner({ booking, onRecord, onChanged }) {
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const c = booking.paymentClaim
  if (!c) return null
  const dismiss = async () => {
    setBusy(true)
    try {
      const res = await api.post(`/admin/bookings/${booking.id}/payment-claim/dismiss`)
      onChanged(res.data.data)
      notify(res.data.message || 'Cleared')
    } catch (err) {
      notify(err.message || 'Could not clear it', 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-wrap items-start gap-4 rounded-xl bg-gradient-to-r from-sea-50 to-white p-4 ring-1 ring-sea-200" role="status">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sea-600 text-white shadow-sm">
        <BadgeCheck size={20} aria-hidden />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-slate-900">The customer says they paid</p>
        <p className="mt-0.5 text-slate-600">
          Reference <strong className="font-mono">{c.reference}</strong>
          {c.amount && <> · {peso(c.amount)}</>} · {when(c.claimedAt)}
        </p>
        {c.note && <p className="mt-0.5 text-slate-600">“{c.note}”</p>}
        <p className="mt-1 text-xs text-slate-500">Check your Wise, GCash or bank account first, then record the payment.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn variant="sea" size="sm" onClick={onRecord}>
          Record this payment
        </Btn>
        <Btn variant="outline" size="sm" onClick={dismiss} disabled={busy}>
          Not received
        </Btn>
      </div>
    </div>
  )
}

/** The customer asked to cancel after the online cutoff. */
export function CancelRequestBanner({ booking, onChanged }) {
  const [decision, setDecision] = useState(null) // 'approve' | 'decline'
  const { notify } = useToast()
  const { register, handleSubmit, setError, reset, formState } = useForm({ defaultValues: { remarks: '' } })
  const r = booking.cancelRequest
  if (!r) return null
  const open = (d) => {
    reset({ remarks: '' })
    setDecision(d)
  }
  const submit = async ({ remarks }) => {
    try {
      const res = await api.post(`/admin/bookings/${booking.id}/cancel-request`, { approve: decision === 'approve', ...(remarks.trim() && { remarks: remarks.trim() }) })
      setDecision(null)
      onChanged(res.data.data)
      notify(res.data.message || 'Saved')
    } catch (err) {
      applyServerErrors(err, setError, ['remarks'])
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-start gap-4 rounded-xl bg-gradient-to-r from-amber-50 to-white p-4 ring-1 ring-amber-200" role="status">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-amber-500 text-white shadow-sm">
          <MessageSquareWarning size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold text-slate-900">The customer asks to cancel</p>
          <p className="mt-0.5 text-slate-600">Sent {when(r.requestedAt)} (after the online-cancellation cutoff).</p>
          {r.reason && <p className="mt-0.5 text-slate-600">“{r.reason}”</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="accent" size="sm" onClick={() => open('approve')}>
            <Ban size={14} aria-hidden /> Approve and cancel
          </Btn>
          <Btn variant="outline" size="sm" onClick={() => open('decline')}>
            Decline
          </Btn>
        </div>
      </div>
      {decision && (
        <Modal
          title={decision === 'approve' ? `Cancel ${booking.referenceNo}` : `Decline the request for ${booking.referenceNo}`}
          onClose={() => setDecision(null)}
          footer={
            <>
              <Btn variant="ghost" onClick={() => setDecision(null)}>
                Back
              </Btn>
              <Btn variant={decision === 'approve' ? 'accent' : 'primary'} type="submit" form="cancel-request-form" disabled={formState.isSubmitting}>
                {formState.isSubmitting ? 'Saving…' : decision === 'approve' ? 'Cancel reservation' : 'Decline request'}
              </Btn>
            </>
          }
        >
          <form id="cancel-request-form" onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
            <p className="text-sm text-slate-600">
              {decision === 'approve' ? 'The reservation is cancelled and the customer is emailed. Record any refund on the payments panel.' : 'The reservation stays active and the customer is emailed your note.'}
            </p>
            <FormAlert>{formState.errors.root?.message}</FormAlert>
            <Field label="Note to the customer" htmlFor="cr-remarks" optional error={formState.errors.remarks?.message}>
              <textarea id="cr-remarks" rows={3} className={inputCls(formState.errors.remarks)} {...register('remarks', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
            </Field>
          </form>
        </Modal>
      )}
    </>
  )
}

/** Pick-up time for this reservation (the driver's route), shown to the customer and in emails. */
export function PickupTime({ booking, onChanged }) {
  const [open, setOpen] = useState(false)
  const { notify } = useToast()
  const { register, handleSubmit, setError, reset, formState } = useForm({ defaultValues: { pickupTime: booking.pickupTime ?? '' } })
  const editable = !['REJECTED', 'CANCELLED', 'COMPLETED'].includes(booking.status)
  const save = async ({ pickupTime }) => {
    try {
      const res = await api.patch(`/admin/bookings/${booking.id}/pickup-time`, { pickupTime: pickupTime || null })
      setOpen(false)
      onChanged(res.data.data)
      notify(res.data.message || 'Saved')
    } catch (err) {
      applyServerErrors(err, setError, ['pickupTime'])
    }
  }
  if (open) {
    return (
      <form onSubmit={handleSubmit(save)} noValidate className="mt-2 flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
        <Field label="Pick-up time" htmlFor="pickup-time" error={formState.errors.pickupTime?.message || formState.errors.root?.message} hint="Leave empty to use the departure time.">
          <input id="pickup-time" type="time" className={`${inputCls(formState.errors.pickupTime)} w-40`} {...register('pickupTime')} />
        </Field>
        <Btn type="submit" size="sm" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Saving…' : 'Save'}
        </Btn>
        <Btn variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Btn>
      </form>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <Clock3 size={16} className="text-accent-600" aria-hidden />
      <span className="text-slate-500">Pick-up time:</span>
      {booking.pickupTime ? <span className="font-medium text-slate-800">{formatTime(booking.pickupTime)}</span> : <span className="italic text-slate-500">Departure time{booking.schedule?.departureTime ? ` (${formatTime(booking.schedule.departureTime)})` : ''}</span>}
      {editable && (
        <button
          type="button"
          onClick={() => {
            reset({ pickupTime: booking.pickupTime ?? '' })
            setOpen(true)
          }}
          className="font-semibold text-sea-700 hover:underline"
        >
          {booking.pickupTime ? 'Change' : 'Set'}
        </button>
      )}
    </div>
  )
}

/** Travelers passed to a partner agency (when a departure is over capacity). */
export function TransferPanel({ booking, onChanged }) {
  const [open, setOpen] = useState(false)
  const { notify } = useToast()
  const t = booking.transfer
  const { register, handleSubmit, setError, reset, formState } = useForm()
  const e = formState.errors
  const start = () => {
    reset({ transferredTo: t?.to ?? '', transferredTravelers: t?.travelers ?? booking.numTravelers, transferNote: t?.note ?? '' })
    setOpen(true)
  }
  const send = async (body, msg) => {
    try {
      const res = await api.patch(`/admin/bookings/${booking.id}/transfer`, body)
      setOpen(false)
      onChanged(res.data.data)
      notify(res.data.message || msg)
    } catch (err) {
      applyServerErrors(err, setError, ['transferredTo', 'transferredTravelers', 'transferNote'])
    }
  }
  const save = (v) => send({ transferredTo: v.transferredTo.trim(), transferredTravelers: Number(v.transferredTravelers), transferNote: v.transferNote.trim() || null }, 'Transfer saved')
  if (['REJECTED', 'CANCELLED'].includes(booking.status) && !t) return null

  return (
    <Panel title="Partner agency">
      {open ? (
        <form onSubmit={handleSubmit(save)} noValidate className="space-y-3">
          <FormAlert>{e.root?.message}</FormAlert>
          <Field label="Agency" htmlFor="tr-to" error={e.transferredTo?.message}>
            <input id="tr-to" autoFocus className={inputCls(e.transferredTo)} placeholder="Sister agency name" {...register('transferredTo', { required: 'Enter the partner agency', maxLength: { value: 150, message: 'Use 150 characters or fewer' } })} />
          </Field>
          <Field label="Travelers transferred" htmlFor="tr-n" error={e.transferredTravelers?.message} hint={`Of ${booking.numTravelers} on this reservation.`}>
            <input id="tr-n" type="number" min="1" max={booking.numTravelers} className={inputCls(e.transferredTravelers)} {...register('transferredTravelers', { required: 'How many travelers?', min: { value: 1, message: 'At least 1' }, max: { value: booking.numTravelers, message: `At most ${booking.numTravelers}` } })} />
          </Field>
          <Field label="Note" htmlFor="tr-note" optional error={e.transferNote?.message}>
            <input id="tr-note" className={inputCls(e.transferNote)} {...register('transferNote', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Btn type="submit" size="sm" disabled={formState.isSubmitting}>
              {formState.isSubmitting ? 'Saving…' : 'Save transfer'}
            </Btn>
            <Btn variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Btn>
          </div>
        </form>
      ) : t ? (
        <div className="text-sm">
          <p className="flex items-center gap-2 font-medium text-slate-800">
            <ArrowRightLeft size={16} className="text-sea-600" aria-hidden /> {t.travelers} traveler(s) with {t.to}
          </p>
          {t.note && <p className="mt-1 text-slate-600">{t.note}</p>}
          <p className="mt-1 text-xs text-slate-500">Since {when(t.at)}</p>
          <div className="mt-3 flex gap-3 text-xs font-semibold">
            <button type="button" onClick={start} className="text-sea-700 hover:underline">
              Change
            </button>
            <button type="button" onClick={() => send({ transferredTo: null }, 'Transfer removed')} className="text-accent-700 hover:underline">
              Undo transfer
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-500">Over capacity? Record which travelers go with a sister agency. It shows on the manifest and in reports.</p>
          <Btn variant="outline" size="sm" className="mt-3" onClick={start}>
            <ArrowRightLeft size={14} aria-hidden /> Transfer travelers
          </Btn>
        </>
      )}
    </Panel>
  )
}
