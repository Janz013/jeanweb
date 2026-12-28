import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { CheckCircle2, Send } from 'lucide-react'
import Button from '../ui/Button'
import api from '../../lib/api'

const inputCls = (invalid) =>
  `w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 ${invalid ? 'border-rose-500 focus:ring-rose-100' : 'border-slate-200 focus:border-sea-400 focus:ring-sea-100'}`

function Field({ label, error, children, optional, htmlFor }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
        {label} {optional && <span className="font-normal text-slate-400">(optional)</span>}
      </label>
      {children}
      {error && (
        <p className="mt-1 text-sm text-rose-700" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * "Send us a message": sends an inquiry the staff answer by email. Used on the Contact page and in the
 * floating chat button's pop-up; `idPrefix` keeps field ids unique when both are on screen.
 */
export default function ContactForm({ idPrefix = 'c', rows = 6 }) {
  const [sent, setSent] = useState(null)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { name: '', email: '', phone: '', subject: '', message: '', website: '' } })

  const onSubmit = async (values) => {
    try {
      const res = await api.post('/inquiries', values)
      setSent(res.data.message || 'Thank you! We received your message.')
      reset()
    } catch (err) {
      if (err.errors?.length) {
        for (const e of err.errors) setError(e.field in values ? e.field : 'root', { message: e.message })
      } else {
        setError('root', { message: err.status === 429 ? 'Too many messages. Please try again later.' : err.message || 'Could not send your message.' })
      }
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl bg-sea-50 p-8 text-center ring-1 ring-sea-200" role="status">
        <CheckCircle2 className="mx-auto mb-3 text-emerald-600" size={40} aria-hidden />
        <p className="font-display text-lg font-semibold text-brand-700">{sent}</p>
        <button type="button" onClick={() => setSent(null)} className="mt-4 text-sm font-semibold text-brand-700 underline">
          Send another message
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5" aria-label="Contact form">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" error={errors.name?.message} htmlFor={`${idPrefix}-name`}>
          <input id={`${idPrefix}-name`} autoComplete="name" className={inputCls(errors.name)} aria-invalid={!!errors.name} {...register('name', { required: 'Please enter your name', maxLength: { value: 200, message: 'Name is too long' } })} />
        </Field>
        <Field label="Email" error={errors.email?.message} htmlFor={`${idPrefix}-email`}>
          <input
            id={`${idPrefix}-email`}
            type="email"
            autoComplete="email"
            className={inputCls(errors.email)}
            aria-invalid={!!errors.email}
            {...register('email', { required: 'Please enter your email', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Please enter a valid email' } })}
          />
        </Field>
        <Field label="Phone" optional error={errors.phone?.message} htmlFor={`${idPrefix}-phone`}>
          <input id={`${idPrefix}-phone`} type="tel" autoComplete="tel" className={inputCls(errors.phone)} aria-invalid={!!errors.phone} {...register('phone', { pattern: { value: /^[+0-9()\-\s]{7,20}$/, message: 'Please enter a valid phone number' } })} />
        </Field>
        <Field label="Subject" error={errors.subject?.message} htmlFor={`${idPrefix}-subject`}>
          <input id={`${idPrefix}-subject`} className={inputCls(errors.subject)} aria-invalid={!!errors.subject} {...register('subject', { required: 'Please enter a subject', maxLength: { value: 200, message: 'Subject is too long' } })} />
        </Field>
      </div>
      <Field label="Message" error={errors.message?.message} htmlFor={`${idPrefix}-message`}>
        <textarea id={`${idPrefix}-message`} rows={rows} className={inputCls(errors.message)} aria-invalid={!!errors.message} {...register('message', { required: 'Please enter your message', maxLength: { value: 5000, message: 'Message is too long (max 5000 characters)' } })} />
      </Field>
      {/* Honeypot: hidden from people, filled in by bots. */}
      <div className="hidden" aria-hidden>
        <label>
          Website <input tabIndex={-1} autoComplete="off" {...register('website')} />
        </label>
      </div>
      {errors.root && (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800" role="alert">
          {errors.root.message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={isSubmitting}>
        <Send size={18} aria-hidden /> {isSubmitting ? 'Sending…' : 'Send message'}
      </Button>
      <p className="text-xs text-slate-500">
        We use your details only to answer your message. See our <Link to="/privacy" className="font-semibold text-sea-700 hover:underline">Privacy Policy</Link>.
      </p>
    </form>
  )
}
