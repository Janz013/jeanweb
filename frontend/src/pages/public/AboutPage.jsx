import { AGENCY_NAME } from '../../lib/brand'
import { CheckCircle2, Compass, Eye, ShieldAlert, Target } from 'lucide-react'
import Container from '../../components/ui/Container'
import PageHeader from '../../components/ui/PageHeader'
import ReadMore from '../../components/ui/ReadMore'
import Reveal from '../../components/ui/Reveal'
import SectionHeading from '../../components/ui/SectionHeading'
import Button from '../../components/ui/Button'
import { Loading } from '../../components/ui/States'
import { useSettings } from '../../context/settings'
import PolicyText from '../../components/booking/PolicyText'
import usePageTitle from '../../hooks/usePageTitle'

const DEFAULT_BACKGROUND =
  'We are a local travel agency based in Puerto Princesa City. We run day tours to the Puerto Princesa Underground River and around the city, with licensed guides, boatmen and drivers, and roundtrip van transfers from your hotel.'

export default function AboutPage() {
  usePageTitle('About us')
  const { settings, loading } = useSettings()
  const about = settings?.about ?? {}
  const policy = settings?.cancellation_policy
  const name = settings?.company?.name || AGENCY_NAME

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
          <section className="py-8 sm:py-16">
            <Container className="grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
              <Reveal>
                <SectionHeading eyebrow="Who we are" title="Local guides, trips made easy" />
                <ReadMore lines={5} className="whitespace-pre-line text-slate-600" about="us">
                  {[about.background || DEFAULT_BACKGROUND, about.history].filter(Boolean).join('\n\n')}
                </ReadMore>
              </Reveal>
              <img src="/brand/logo-badge.webp" alt={`${name} logo`} className="mx-auto hidden w-full max-w-sm rounded-full shadow-lg sm:block" />
            </Container>
          </section>

          {statements.length > 0 && (
            <section className="bg-white py-8 sm:py-16">
              <Container className="grid gap-4 md:grid-cols-2 md:gap-6">
                {statements.map((s) => (
                  <div key={s.title} className="rounded-2xl bg-brand-50 p-5 sm:p-8">
                    <s.icon className="mb-3 text-sea-600" aria-hidden />
                    <h2 className="text-xl font-bold">{s.title}</h2>
                    <ReadMore lines={4} className="mt-2 text-slate-600" about={s.title.toLowerCase()}>
                      {s.text}
                    </ReadMore>
                  </div>
                ))}
              </Container>
            </section>
          )}

          <section className="py-8 sm:py-16">
            <Container className="grid gap-8 sm:gap-10 lg:grid-cols-2">
              {about.services?.length > 0 && (
                <Reveal>
                  <SectionHeading eyebrow="What we offer" title="Our services" />
                  <ul className="space-y-2 max-sm:text-sm sm:space-y-3">
                    {about.services.map((s) => (
                      <li key={s} className="flex items-start gap-3 rounded-xl bg-white p-3 ring-1 sm:p-4 ring-slate-200">
                        <Compass className="mt-0.5 shrink-0 text-sea-600" size={20} aria-hidden /> <span className="font-medium text-brand-700">{s}</span>
                      </li>
                    ))}
                  </ul>
                </Reveal>
              )}
              {about.whyChooseUs?.length > 0 && (
                <Reveal>
                  <SectionHeading eyebrow="Why travel with us" title="Why choose us" />
                  <ul className="space-y-2 max-sm:text-sm sm:space-y-3">
                    {about.whyChooseUs.map((s) => (
                      <li key={s} className="flex items-start gap-3 rounded-xl bg-white p-3 ring-1 sm:p-4 ring-slate-200">
                        <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-600" size={20} aria-hidden /> <span className="font-medium text-brand-700">{s}</span>
                      </li>
                    ))}
                  </ul>
                </Reveal>
              )}
            </Container>
          </section>

          {policy && (
            <section id="policies" className="scroll-mt-24 bg-white py-8 sm:py-16">
              <Container className="max-w-3xl">
                <SectionHeading eyebrow="Policies" title="Cancellation and refunds" />
                <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:p-6">
                  <ShieldAlert className="mt-0.5 hidden shrink-0 text-rose-800 sm:block" size={20} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <PolicyText policy={policy} summaryClass="font-semibold text-rose-800" casesClass="text-slate-700" notesClass="text-sm text-slate-600" />
                  </div>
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
