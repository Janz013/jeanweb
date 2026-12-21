import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import AuthShell from '../../components/auth/AuthShell'
import Button from '../../components/ui/Button'
import { Field, FormAlert, PasswordInput } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { useAuth } from '../../context/auth'
import usePageTitle from '../../hooks/usePageTitle'
import { applyServerErrors, EMAIL_RULES } from '../../lib/formErrors'
import { homeFor, safeNext } from '../../lib/redirect'

export default function LoginPage() {
  usePageTitle('Staff login')
  const { login } = useAuth()
  const navigate = useNavigate()
  const [sp] = useSearchParams()
  const next = sp.get('next')
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: '', password: '', rememberMe: false } })

  const onSubmit = async (values) => {
    try {
      const user = await login(values)
      navigate(safeNext(next, homeFor(user)), { replace: true })
    } catch (err) {
      applyServerErrors(err, setError, ['email', 'password'])
    }
  }

  return (
    <AuthShell
      title="Staff login"
      subtitle="For On-It Palawan staff and administrators."
      footer={
        <>
          Booked a tour?{' '}
          <Link to="/bookings/track" className="font-semibold text-brand-700 hover:underline">
            Track your reservation
          </Link>{' '}
          (no account needed).
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5" aria-label="Log in">
        <FormAlert>{errors.root?.message}</FormAlert>
        <Field label="Email" htmlFor="login-email" error={errors.email?.message}>
          <input id="login-email" type="email" autoComplete="email" className={inputCls(errors.email)} aria-invalid={!!errors.email} {...register('email', EMAIL_RULES)} />
        </Field>
        <Field label="Password" htmlFor="login-password" error={errors.password?.message}>
          <PasswordInput id="login-password" autoComplete="current-password" invalid={!!errors.password} {...register('password', { required: 'Please enter your password' })} />
        </Field>
        <div className="flex items-center justify-between gap-3 text-sm">
          <label className="flex items-center gap-2 text-slate-700">
            <input type="checkbox" className="h-4 w-4 rounded accent-sea-600" {...register('rememberMe')} /> Keep me logged in
          </label>
          <Link to="/forgot-password" className="font-semibold text-brand-700 hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          <LogIn size={18} aria-hidden /> {isSubmitting ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthShell>
  )
}
