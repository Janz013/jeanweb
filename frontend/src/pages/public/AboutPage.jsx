import { CheckCircle2, Compass, Eye, ShieldAlert, Target } from 'lucide-react'
import Container from '../../components/ui/Container'
import PageHeader from '../../components/ui/PageHeader'
import SectionHeading from '../../components/ui/SectionHeading'
import Button from '../../components/ui/Button'
import { Loading } from '../../components/ui/States'
import { useSettings } from '../../context/settings'
import usePageTitle from '../../hooks/usePageTitle'
import { brandMark, brandName, brandShort } from '../../lib/brand'

const defaultBackground = (name) =>
  `${name} is a local travel agency based in Puerto Princesa City. We run day tours to the Puerto Princesa Underground River and around the city, with licensed guides, boatmen and drivers, and roundtrip van transfers from your hotel.`

export default function AboutPage() {
  usePageTitle('About us')
  const { settings, loading } = useSettings()
  const about = settings?.about ?? {}
  const policy = settings?.cancellation_policy
  const name = brandName(settings)

  const statements = [
    about.mission && { icon: Target, title: 'Our mission', text: about.mission },
    about.vision && { icon: Eye, title: 'Our vision', text: about.vision },
  ].filter(Boolean)

  return (
    <>
      <PageHeader eyebrow="About us" title={name} subtitle={settings?.company?.tagline || 'Your local partner for tours in Puerto Princesa, Palawan.'} />

      {loading ? (
        <Loading />
      ) : (
        <>
          <section className="py-16">
            <Container className="grid gap-12 lg:grid-cols-2 lg:items-center">
              <div>
                <SectionHeading eyebrow="Who we are" title="Local, licensed, and here for you" />
                <div className="space-y-4 text-slate-600">
                  <p>{about.background || defaultBackground(name)}</p>
                  {about.history && <p>{about.history}</p>}
                </div>
              </div>
              <img src={brandMark(settings)} alt={`${name} logo`} className="mx-auto w-full max-w-sm rounded-3xl bg-white p-6 shadow-lg ring-1 ring-slate-200" />
            </Container>
          </section>

          {statements.length > 0 && (
            <section className="bg-white py-16">
              <Container className="grid gap-6 md:grid-cols-2">
                {statements.map((s) => (
                  <div key={s.title} className="rounded-2xl bg-brand-50 p-8">
                    <s.icon className="mb-3 text-sea-600" aria-hidden />
                    <h2 className="text-xl font-bold">{s.title}</h2>
                    <p className="mt-2 text-slate-600">{s.text}</p>
                  </div>
                ))}
              </Container>
            </section>
          )}

          <section className="py-16">
            <Container className="grid gap-10 lg:grid-cols-2">
              {about.services?.length > 0 && (
                <div>
                  <SectionHeading eyebrow="What we offer" title="Our services" />
                  <ul className="space-y-3">
                    {about.services.map((s) => (
                      <li key={s} className="flex items-start gap-3 rounded-xl bg-white p-4 ring-1 ring-slate-200">
                        <Compass className="mt-0.5 shrink-0 text-sea-600" size={20} aria-hidden /> <span className="font-medium text-brand-700">{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {about.whyChooseUs?.length > 0 && (
                <div>
                  <SectionHeading eyebrow="Why travel with us" title={`Why choose ${brandShort(settings)}`} />
                  <ul className="space-y-3">
                    {about.whyChooseUs.map((s) => (
                      <li key={s} className="flex items-start gap-3 rounded-xl bg-white p-4 ring-1 ring-slate-200">
                        <CheckCircle2 className="mt-0.5 shrink-0 text-sea-600" size={20} aria-hidden /> <span className="font-medium text-brand-700">{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Container>
          </section>

          {policy && (
            <section id="policies" className="scroll-mt-24 bg-white py-16">
              <Container className="max-w-3xl">
                <SectionHeading eyebrow="Policies" title="Cancellation and refunds" />
                <div className="rounded-2xl border border-accent-200 bg-accent-50 p-6">
                  <p className="flex items-start gap-2 font-semibold text-accent-800">
                    <ShieldAlert className="mt-0.5 shrink-0" size={20} aria-hidden /> {policy.summary}
                  </p>
                  {policy.refundableCases?.length > 0 && (
                    <ul className="mt-4 list-disc space-y-2 pl-6 text-slate-700">
                      {policy.refundableCases.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  )}
                  {policy.notes && <p className="mt-4 text-sm text-slate-600">{policy.notes}</p>}
                </div>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Button to="/tours">Browse tours</Button>
                  <Button to="/contact" variant="outline">
                    Contact us
                  </Button>
                </div>
              </Container>
            </section>
          )}
        </>
      )}
    </>
  )
}
