import { useForm } from 'react-hook-form'
import api from '../../lib/api'
import { Btn, Modal } from './ui'
import { Field, FormAlert } from '../ui/Form'
import { inputCls } from '../ui/inputCls'
import { PAYMENT_METHOD } from '../../lib/bookingStatus'
import { peso } from '../../lib/format'
import { todayYmd } from '../../lib/dates'
import { applyServerErrors } from '../../lib/formErrors'
import Select from '../ui/Select'
import DateInput from '../ui/DateInput'

const FIELDS = ['amount', 'method', 'paymentDate', 'transactionReference', 'notes']
const MONEY = /^\d{1,8}(\.\d{1,2})?$/

/**
 * Record a payment or refund on a reservation, or edit an existing record.
 * Money is received outside the website (cash, GCash, bank…); this only records it.
 * The API re-checks every rule (amount vs balance, no future dates, no edits to voided rows).
 */
/** `endpoint` records against something else than one reservation (a whole cart reservation). */
export function PaymentDialog({ booking, type = 'PAYMENT', payment, prefill, endpoint, onClose, onDone }) {
  const editing = Boolean(payment)
  const kind = editing ? payment.type : type
  const refund = kind === 'REFUND'
  const today = todayYmd()
  const received = Number(booking.amountPaid)
  // Largest amount the API will accept (when editing, this row's own amount is freed up first).
  const own = editing && !payment.isVoided ? Number(payment.amount) : 0
  const max = refund ? received + (editing ? own : 0) : Number(booking.totalAmount) - received + (editing ? own : 0)
  // A new payment starts at the 50% deposit still due (the rest is usually paid in person on the tour day).
  const depositDue = Number(booking.depositDue ?? 0)
  const suggested = !refund && depositDue > 0 ? Math.min(depositDue, max) : max
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: editing
      ? { amount: payment.amount, method: payment.method, paymentDate: payment.paymentDate, transactionReference: payment.transactionReference ?? '', notes: payment.notes ?? '' }
      : { amount: suggested > 0 ? suggested.toFixed(2) : '', method: '', paymentDate: today, transactionReference: '', notes: '', ...prefill },
  })
  const { errors, isSubmitting } = formState

  const onSubmit = async (v) => {
    const body = { amount: v.amount.trim(), method: v.method, paymentDate: v.paymentDate, transactionReference: v.transactionReference.trim() || null, notes: v.notes.trim() || null }
    try {
      const res = editing ? await api.patch(`/admin/payments/${payment.id}`, body) : await api.post(endpoint ?? `/admin/bookings/${booking.id}/payments`, { type: kind, ...body })
      onDone(res.data.data, res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, FIELDS)
    }
  }

  const title = `${editing ? 'Edit' : 'Record'} ${refund ? 'refund' : 'payment'}: ${booking.referenceNo}`
  const label = refund ? 'Refund' : 'Payment'
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Back
          </Btn>
          <Btn variant={refund ? 'accent' : 'sea'} type="submit" form="payment-form" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : editing ? 'Save changes' : `Record ${label.toLowerCase()}`}
          </Btn>
        </>
      }
    >
      <form id="payment-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">
          {refund
            ? `Record money given back to the traveler. Up to ${peso(Math.max(max, 0))} can be refunded.`
            : `Record money the agency has already received (cash, GCash, Maya or bank). Balance due: ${peso(Math.max(max, 0))}${depositDue > 0 ? `, of which the 50% deposit still needed: ${peso(depositDue)}` : ''}.`}{' '}
          The traveler is emailed a receipt.
        </p>
        <FormAlert>{errors.root?.message}</FormAlert>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (₱)" htmlFor="amount" error={errors.amount?.message}>
            <input
              id="amount"
              inputMode="decimal"
              autoComplete="off"
              className={inputCls(errors.amount)}
              aria-invalid={errors.amount ? true : undefined}
              {...register('amount', {
                validate: (s) => {
                  const t = String(s).trim()
                  if (!MONEY.test(t)) return 'Enter an amount like 1500 or 1500.50'
                  if (Number(t) <= 0) return 'Must be more than 0'
                  if (Number(t) > max + 1e-9) return `Max ${peso(Math.max(max, 0))}`
                  return true
                },
              })}
            />
          </Field>
          <Field label="Method" htmlFor="method" error={errors.method?.message}>
            <Select id="method" className={inputCls(errors.method)} aria-invalid={errors.method ? true : undefined} {...register('method', { required: 'Choose a method' })}>
              <option value="">Choose…</option>
              {Object.entries(PAYMENT_METHOD).map(([value, l]) => (
                <option key={value} value={value}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`Date ${refund ? 'refunded' : 'received'}`} htmlFor="paymentDate" error={errors.paymentDate?.message}>
            <DateInput id="paymentDate" max={today} className={inputCls(errors.paymentDate)} {...register('paymentDate', { required: 'Choose a date', validate: (d) => d <= today || 'Cannot be in the future' })} />
          </Field>
          <Field label="Transaction / receipt no." htmlFor="transactionReference" optional error={errors.transactionReference?.message}>
            <input id="transactionReference" autoComplete="off" className={inputCls(errors.transactionReference)} placeholder="e.g. GCash ref no." {...register('transactionReference', { maxLength: { value: 100, message: 'Use 100 characters or fewer' } })} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="notes" optional hint="Only staff can see this." error={errors.notes?.message}>
          <textarea id="notes" rows={2} className={inputCls(errors.notes)} {...register('notes', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
        </Field>
      </form>
    </Modal>
  )
}

/** ADMIN only: void a wrong entry. The row stays for the audit trail but no longer counts. */
export function VoidDialog({ payment, referenceNo, onClose, onDone }) {
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { reason: '' } })
  const { errors, isSubmitting } = formState
  const onSubmit = async ({ reason }) => {
    try {
      const res = await api.post(`/admin/payments/${payment.id}/void`, { reason: reason.trim() })
      onDone(res.data.data, res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['reason'])
    }
  }
  return (
    <Modal
      size="sm"
      title={`Void ${payment.type === 'REFUND' ? 'refund' : 'payment'}: ${referenceNo}`}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Back
          </Btn>
          <Btn variant="accent" type="submit" form="void-form" disabled={isSubmitting}>
            {isSubmitting ? 'Voiding…' : 'Void'}
          </Btn>
        </>
      }
    >
      <form id="void-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">
          {peso(payment.amount)} by {PAYMENT_METHOD[payment.method] ?? payment.method} will no longer count toward the reservation. The record is kept with your reason and cannot be undone.
        </p>
        <FormAlert>{errors.root?.message}</FormAlert>
        <Field label="Reason" htmlFor="reason" error={errors.reason?.message}>
          <textarea id="reason" rows={3} className={inputCls(errors.reason)} {...register('reason', { validate: (v) => v.trim().length > 0 || 'Please give a reason', maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
        </Field>
      </form>
    </Modal>
  )
}
