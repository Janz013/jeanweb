import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, KeyRound } from 'lucide-react'
import AuthShell from '../../components/auth/AuthShell'
import Button from '../../components/ui/Button'
import { Field, FormAlert, PasswordInput } from '../../components/ui/Form'
import { useAuth } from '../../context/auth'
import usePageTitle from '../../hooks/usePageTitle'
import api from '../../lib/api'
import { applyServerErrors, PASSWORD_RULES } from '../../lib/formErrors'

export default function ResetPasswordPage() {
  usePageTitle('Choose a new password')
  const [sp] = useSearchParams()
  const token = sp.get('token') ?? ''
  const { setUser } = useAuth()
  const [done, setDone] = useState(null)
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { password: '', confirmPassword: '' } })

  const onSubmit = async ({ password }) => {
    try {
      const res = await api.post('/auth/reset-password', { token, password })
      setUser(null) // the API ends every session for this account
      setDone(res.data.message)
    } catch (err) {
      // A bad/expired token comes back as a 400 or a 422 on "token"; both mean "request a new link".
      if (err.errors?.some((e) => e.field === 'token')) {
        setError('root', { message: 'This reset link is invalid or has expired. Please request a new one.' })
      } else {
        applyServerErrors(err, setError, ['password'])
      }
    }
  }

  const footer = (
    <Link to="/admin/login" className="font-semibold text-brand-700 hover:underline">
      Back to log in
    </Link>
  )

  if (token.length < 20) {
    return (
      <AuthShell title="Reset link not valid" footer={footer}>
        <p className="text-slate-600">This password reset link is incomplete. Please open the link from the email again, or request a new one.</p>
        <Button to="/forgot-password" className="mt-5 w-full">
          Request a new link
        </Button>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Choose a new password" subtitle="For your security, you will be logged out of all devices." footer={footer}>
      {done ? (
        <div className="text-center" role="status">
          <CheckCircle2 className="mx-auto mb-3 text-emerald-600" size={40} aria-hidden />
          <p className="font-medium text-brand-700">{done}</p>
          <Button to="/admin/login" className="mt-5 w-full">
            Log in
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5" aria-label="Reset password">
          <FormAlert>
            {errors.root?.message}
            {errors.root && (
              <>
                {' '}
                <Link to="/forgot-password" className="font-semibold underline">
                  Request a new link
                </Link>
              </>
            )}
          </FormAlert>
          <Field label="New password" htmlFor="reset-password" error={errors.password?.message} hint="At least 10 characters, with a letter and a number">
            <PasswordInput id="reset-password" autoComplete="new-password" invalid={!!errors.password} {...register('password', PASSWORD_RULES)} />
          </Field>
          <Field label="Confirm new password" htmlFor="reset-confirm" error={errors.confirmPassword?.message}>
            <PasswordInput id="reset-confirm" autoComplete="new-password" invalid={!!errors.confirmPassword} {...register('confirmPassword', { required: 'Please confirm your password', validate: (v) => v === getValues('password') || 'Passwords do not match' })} />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            <KeyRound size={18} aria-hidden /> {isSubmitting ? 'Saving…' : 'Save new password'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
