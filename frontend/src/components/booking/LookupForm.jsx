import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Mail } from 'lucide-react'
import api from '../../lib/api'
import { Field, FormAlert } from '../ui/Form'
import { inputCls } from '../ui/inputCls'
import { applyServerErrors, EMAIL_RULES } from '../../lib/formErrors'

/**
 * "Find my reservation": reference number + email. The API always answers with the same
 * message (so it cannot be used to check whose reservation is whose) and emails a fresh link.
 */
export default function LookupForm({ defaultReference = '' }) {
  const [sentTo, setSentTo] = useState(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { referenceNo: defaultReference, email: '' } })

  const onSubmit = async (values) => {
    try {
      const res = await api.post('/bookings/track/lookup', { referenceNo: values.referenceNo.trim(), email: values.email.trim() })
      setSentTo(res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['referenceNo', 'email'])
    }
  }

  if (sentTo) {
    return (
      <div className="rounded-xl bg-sea-50 p-5 text-sea-900 ring-1 ring-sea-200" role="status">
        <p className="flex items-center gap-2 font-semibold">
          <Mail size={18} aria-hidden /> Check your email
        </p>
        <p className="mt-1 text-sm">{sentTo}</p>
        <p className="mt-2 text-xs text-sea-800">The link replaces any older link we sent. It may take a few minutes to arrive; check your spam folder too.</p>
        <button type="button" onClick={() => setSentTo(null)} className="mt-3 text-sm font-semibold text-brand-700 underline">
          Try a different reference number
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <FormAlert>{errors.root?.message}</FormAlert>
      <Field label="Reference number" htmlFor="lookup-ref" error={errors.referenceNo?.message} hint="For example OIP-261216-AB12CD. It is in your confirmation email.">
        <input
          id="lookup-ref"
          autoComplete="off"
          className={`${inputCls(errors.referenceNo)} uppercase`}
          aria-invalid={errors.referenceNo ? true : undefined}
          {...register('referenceNo', {
            required: 'Please enter your reference number',
            pattern: { value: /^\s*[A-Za-z0-9]{2,10}-[A-Za-z0-9-]{4,24}\s*$/, message: 'Enter a valid reference number' },
          })}
        />
      </Field>
      <Field label="Email used for the reservation" htmlFor="lookup-email" error={errors.email?.message}>
        <input id="lookup-email" type="email" autoComplete="email" className={inputCls(errors.email)} aria-invalid={errors.email ? true : undefined} {...register('email', EMAIL_RULES)} />
      </Field>
      <button type="submit" disabled={isSubmitting} className="w-full rounded-lg bg-brand-700 py-3 font-semibold text-white hover:bg-brand-800 disabled:opacity-60">
        {isSubmitting ? 'Sending…' : 'Email me a link'}
      </button>
    </form>
  )
}
