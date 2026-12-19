import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from 'lucide-react'
import Container from '../../components/ui/Container'
import PageHeader from '../../components/ui/PageHeader'
import Button from '../../components/ui/Button'
import FacebookIcon from '../../components/ui/FacebookIcon'
import { useSettings } from '../../context/settings'
import usePageTitle from '../../hooks/usePageTitle'
import api from '../../lib/api'

const inputCls = (invalid) =>
  `w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 ${invalid ? 'border-accent-500 focus:ring-accent-100' : 'border-slate-200 focus:border-sea-400 focus:ring-sea-100'}`

function Field({ label, error, children, optional, htmlFor }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
        {label} {optional && <span className="font-normal text-slate-400">(optional)</span>}
      </label>
      {children}
      {error && (
        <p className="mt-1 text-sm text-accent-700" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export function ContactForm() {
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
        <CheckCircle2 className="mx-auto mb-3 text-sea-600" size={40} aria-hidden />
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
        <Field label="Full name" error={errors.name?.message} htmlFor="c-name">
          <input id="c-name" autoComplete="name" className={inputCls(errors.name)} aria-invalid={!!errors.name} {...register('name', { required: 'Please enter your name', maxLength: { value: 200, message: 'Name is too long' } })} />
        </Field>
        <Field label="Email" error={errors.email?.message} htmlFor="c-email">
          <input
            id="c-email"
            type="email"
            autoComplete="email"
            className={inputCls(errors.email)}
            aria-invalid={!!errors.email}
            {...register('email', { required: 'Please enter your email', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Please enter a valid email' } })}
          />
        </Field>
        <Field label="Phone" optional error={errors.phone?.message} htmlFor="c-phone">
          <input id="c-phone" type="tel" autoComplete="tel" className={inputCls(errors.phone)} aria-invalid={!!errors.phone} {...register('phone', { pattern: { value: /^[+0-9()\-\s]{7,20}$/, message: 'Please enter a valid phone number' } })} />
        </Field>
        <Field label="Subject" error={errors.subject?.message} htmlFor="c-subject">
          <input id="c-subject" className={inputCls(errors.subject)} aria-invalid={!!errors.subject} {...register('subject', { required: 'Please enter a subject', maxLength: { value: 200, message: 'Subject is too long' } })} />
        </Field>
      </div>
      <Field label="Message" error={errors.message?.message} htmlFor="c-message">
        <textarea id="c-message" rows={6} className={inputCls(errors.message)} aria-invalid={!!errors.message} {...register('message', { required: 'Please enter your message', maxLength: { value: 5000, message: 'Message is too long (max 5000 characters)' } })} />
      </Field>
      {/* Honeypot: hidden from people, filled in by bots. */}
      <div className="hidden" aria-hidden>
        <label>
          Website <input tabIndex={-1} autoComplete="off" {...register('website')} />
        </label>
      </div>
      {errors.root && (
        <p className="rounded-lg bg-accent-50 p-3 text-sm text-accent-800" role="alert">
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

export default function ContactPage() {
  usePageTitle('Contact us')
  const { settings } = useSettings()
  const company = settings?.company ?? {}
  const facebook = settings?.social?.facebook

  const items = [
    company.email && { icon: Mail, label: 'Email', value: company.email, href: `mailto:${company.email}` },
    company.phone && { icon: Phone, label: 'Phone', value: company.phone, href: `tel:${company.phone.replace(/\s+/g, '')}` },
    company.address && { icon: MapPin, label: 'Address', value: company.address },
    company.businessHours && { icon: Clock, label: 'Business hours', value: company.businessHours },
  ].filter(Boolean)

  return (
    <>
      <PageHeader eyebrow="Contact" title="We'd love to hear from you" subtitle="Questions about a tour, group bookings or schedules? Send us a message and we will reply by email." />
      <Container className="grid gap-10 py-12 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4">
          {items.map((i) => (
            <div key={i.label} className="flex items-start gap-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sea-50 text-sea-600">
                <i.icon size={20} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm text-slate-500">{i.label}</p>
                {i.href ? (
                  <a href={i.href} className="break-all font-semibold text-brand-700 hover:text-sea-600">
                    {i.value}
                  </a>
                ) : (
                  <p className="font-semibold text-brand-700">{i.value}</p>
                )}
              </div>
            </div>
          ))}
          {facebook && (
            <a href={facebook} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 rounded-2xl bg-brand-700 p-5 text-white hover:bg-brand-800">
              <FacebookIcon size={24} /> <span className="font-semibold">Message us on Facebook</span>
            </a>
          )}
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
          <h2 className="mb-6 text-xl font-bold">Send us a message</h2>
          <ContactForm />
        </div>
      </Container>
    </>
  )
}
