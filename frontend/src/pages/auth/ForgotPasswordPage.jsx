import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import AuthShell from '../../components/auth/AuthShell'
import Button from '../../components/ui/Button'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import usePageTitle from '../../hooks/usePageTitle'
import api from '../../lib/api'
import { applyServerErrors, EMAIL_RULES } from '../../lib/formErrors'

export default function ForgotPasswordPage() {
  usePageTitle('Forgot password')
  const [sentTo, setSentTo] = useState(null)
  const [message, setMessage] = useState('')
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: '' } })

  const onSubmit = async ({ email }) => {
    try {
      const res = await api.post('/auth/forgot-password', { email })
      setMessage(res.data.message)
      setSentTo(email)
    } catch (err) {
      applyServerErrors(err, setError, ['email'])
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your staff email and we will send you a reset link."
      footer={
        <Link to="/admin/login" className="font-semibold text-brand-700 hover:underline">
          Back to log in
        </Link>
      }
    >
      {sentTo ? (
        <div className="text-center" role="status">
          <MailCheck className="mx-auto mb-3 text-emerald-600" size={40} aria-hidden />
          <p className="font-medium text-brand-700">{message}</p>
          <p className="mt-3 text-sm text-slate-600">
            Check the inbox (and spam folder) for <strong className="break-all">{sentTo}</strong>. The link only works for a short time, so use it soon.
          </p>
          <button type="button" onClick={() => setSentTo(null)} className="mt-4 text-sm font-semibold text-brand-700 underline">
            Use a different email
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5" aria-label="Forgot password">
          <FormAlert>{errors.root?.message}</FormAlert>
          <Field label="Email" htmlFor="forgot-email" error={errors.email?.message}>
            <input id="forgot-email" type="email" autoComplete="email" className={inputCls(errors.email)} aria-invalid={!!errors.email} {...register('email', EMAIL_RULES)} />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
