import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Save, ShieldCheck } from 'lucide-react'
import Button from '../../components/ui/Button'
import { Field, FormAlert, PasswordInput } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { useAuth } from '../../context/auth'
import usePageTitle from '../../hooks/usePageTitle'
import api from '../../lib/api'
import { applyServerErrors, PASSWORD_RULES, PHONE_PATTERN } from '../../lib/formErrors'

function ProfileForm() {
  const { user, setUser } = useAuth()
  const [saved, setSaved] = useState('')
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ defaultValues: { firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? '' } })

  const onSubmit = async (values) => {
    setSaved('')
    try {
      const res = await api.patch('/auth/me', { ...values, phone: values.phone.trim() || null })
      setUser(res.data.data)
      reset({ firstName: res.data.data.firstName, lastName: res.data.data.lastName, phone: res.data.data.phone ?? '' })
      setSaved(res.data.message || 'Profile updated')
    } catch (err) {
      applyServerErrors(err, setError, ['firstName', 'lastName', 'phone'])
    }
  }

  return (
    <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200 sm:p-8">
      <h2 className="text-lg font-bold">Personal details</h2>
      <p className="mb-6 mt-1 text-sm text-slate-600">Shown to other staff, e.g. on reservation history.</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5" aria-label="Personal details">
        <FormAlert>{errors.root?.message}</FormAlert>
        <FormAlert tone="success">{saved && !isDirty ? saved : ''}</FormAlert>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="First name" htmlFor="p-first" error={errors.firstName?.message}>
            <input id="p-first" autoComplete="given-name" className={inputCls(errors.firstName)} aria-invalid={!!errors.firstName} {...register('firstName', { required: 'Please enter your first name', validate: (v) => v.trim() !== '' || 'Please enter your first name', maxLength: { value: 100, message: 'Too long' } })} />
          </Field>
          <Field label="Last name" htmlFor="p-last" error={errors.lastName?.message}>
            <input id="p-last" autoComplete="family-name" className={inputCls(errors.lastName)} aria-invalid={!!errors.lastName} {...register('lastName', { required: 'Please enter your last name', validate: (v) => v.trim() !== '' || 'Please enter your last name', maxLength: { value: 100, message: 'Too long' } })} />
          </Field>
        </div>
        <Field label="Email" htmlFor="p-email" hint="Ask an administrator if your login email needs to change.">
          <input id="p-email" type="email" value={user.email} disabled readOnly className={inputCls(false)} />
        </Field>
        <Field label="Mobile number" htmlFor="p-phone" optional error={errors.phone?.message}>
          <input id="p-phone" type="tel" autoComplete="tel" className={inputCls(errors.phone)} aria-invalid={!!errors.phone} {...register('phone', { pattern: PHONE_PATTERN })} />
        </Field>
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          <Save size={16} aria-hidden /> {isSubmitting ? 'Saving…' : 'Save changes'}
        </Button>
      </form>
    </section>
  )
}

function PasswordForm() {
  const [done, setDone] = useState('')
  const {
    register,
    handleSubmit,
    setError,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' } })

  const onSubmit = async ({ currentPassword, newPassword }) => {
    setDone('')
    try {
      await api.patch('/auth/me/password', { currentPassword, newPassword })
      reset()
      setDone('Password changed. You were logged out on your other devices.')
    } catch (err) {
      // A wrong current password is a 400 with a message; show it on that field.
      if (err.status === 400) setError('currentPassword', { type: 'server', message: err.message })
      else applyServerErrors(err, setError, ['currentPassword', 'newPassword'])
    }
  }

  return (
    <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200 sm:p-8">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <ShieldCheck size={20} className="text-sea-600" aria-hidden /> Change password
      </h2>
      <p className="mb-6 mt-1 text-sm text-slate-600">Changing your password logs you out everywhere else.</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5" aria-label="Change password">
        <FormAlert>{errors.root?.message}</FormAlert>
        <FormAlert tone="success">{done}</FormAlert>
        <Field label="Current password" htmlFor="pw-current" error={errors.currentPassword?.message}>
          <PasswordInput id="pw-current" autoComplete="current-password" invalid={!!errors.currentPassword} {...register('currentPassword', { required: 'Please enter your current password' })} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="New password" htmlFor="pw-new" error={errors.newPassword?.message} hint="At least 10 characters, with a letter and a number">
            <PasswordInput
              id="pw-new"
              autoComplete="new-password"
              invalid={!!errors.newPassword}
              {...register('newPassword', { ...PASSWORD_RULES, validate: { ...PASSWORD_RULES.validate, different: (v) => v !== getValues('currentPassword') || 'Choose a password different from your current one' } })}
            />
          </Field>
          <Field label="Confirm new password" htmlFor="pw-confirm" error={errors.confirmPassword?.message}>
            <PasswordInput id="pw-confirm" autoComplete="new-password" invalid={!!errors.confirmPassword} {...register('confirmPassword', { required: 'Please confirm your new password', validate: (v) => v === getValues('newPassword') || 'Passwords do not match' })} />
          </Field>
        </div>
        <Button type="submit" variant="navy" disabled={isSubmitting}>
          {isSubmitting ? 'Updating…' : 'Update password'}
        </Button>
      </form>
    </section>
  )
}

export default function ProfilePage() {
  usePageTitle('Profile & security')
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-sea-600">Staff account</p>
        <h1 className="text-2xl font-extrabold sm:text-3xl">Profile & security</h1>
      </div>
      <ProfileForm />
      <PasswordForm />
    </div>
  )
}
