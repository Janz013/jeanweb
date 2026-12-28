import { Clock, Mail, MapPin, Phone } from 'lucide-react'
import Container from '../../components/ui/Container'
import PageHeader from '../../components/ui/PageHeader'
import FacebookIcon from '../../components/ui/FacebookIcon'
import ContactForm from '../../components/contact/ContactForm'
import { useSettings } from '../../context/settings'
import usePageTitle from '../../hooks/usePageTitle'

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
      <Container className="grid gap-6 py-6 sm:gap-10 sm:py-12 lg:grid-cols-[1fr_1.4fr]">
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
