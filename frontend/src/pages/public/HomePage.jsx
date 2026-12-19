import { ArrowRight, BadgeCheck, CalendarCheck, ClipboardList, Search, Wallet, ShieldCheck } from 'lucide-react'
import Container from '../../components/ui/Container'
import SectionHeading from '../../components/ui/SectionHeading'
import Button from '../../components/ui/Button'
import HeroBackdrop from '../../components/home/HeroBackdrop'
import HeroPhotoStack from '../../components/home/HeroPhotoStack'
import HomeCta from '../../components/home/HomeCta'
import { CardSkeletons, ErrorState } from '../../components/ui/States'
import TourCard from '../../components/catalogue/TourCard'
import DestinationCard from '../../components/catalogue/DestinationCard'
import ReviewCard from '../../components/catalogue/ReviewCard'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { brandShort } from '../../lib/brand'

const STEPS = [
  { icon: Search, title: 'Choose a tour', text: 'Browse our packages and pick the departure date that suits you.' },
  { icon: ClipboardList, title: 'Reserve online', text: 'Enter your traveler details. No payment is taken on the website.' },
  { icon: CalendarCheck, title: 'We confirm', text: 'Our team reviews your reservation and emails you the confirmation.' },
  { icon: Wallet, title: 'Pay us directly', text: 'Pay by cash, GCash, Maya or bank transfer, then enjoy your trip.' },
]

export default function HomePage() {
  usePageTitle()
  const { data, loading, error, reload } = useApi('/home')
  const about = data?.settings?.about
  const short = brandShort(data?.settings)
  const homepage = data?.settings?.homepage ?? {}
  const why = about?.whyChooseUs?.length ? about.whyChooseUs : []
  const tours = data?.featuredTours?.length ? data.featuredTours : data?.popularTours
  // Background slideshow: photos staff uploaded in Settings → Home page, else the built-in Palawan photos.
  const backdrop = loading && !data ? null : (data?.settings?.homepage?.heroBackgrounds ?? []).map((h) => (typeof h === 'string' ? h : h?.url))
  const heroPhotos = [
    ...(data?.settings?.homepage?.heroImages ?? []).map((h) => (typeof h === 'string' ? h : h?.url)),
    ...(data?.featuredTours ?? []).map((t) => t.coverImageUrl),
    ...(data?.popularTours ?? []).map((t) => t.coverImageUrl),
    ...(data?.featuredDestinations ?? []).map((d) => d.coverImageUrl),
  ]

  return (
    <>
      {/* Photo background for the whole page: it stays in place while the sections scroll over it. */}
      <HeroBackdrop photos={backdrop} className="fixed inset-0 -z-10" />

      {/* Hero */}
      <section className="relative overflow-hidden">
        {/* Shade the photos so the white text stays readable on any picture */}
        <div className="absolute inset-0 bg-gradient-to-r from-brand-950/85 via-brand-950/55 to-brand-950/20" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-brand-950/40 to-transparent" />
        <Container className="relative pb-20 pt-[calc(5rem+var(--bar,0px))] sm:pb-28 sm:pt-[calc(7rem+var(--bar,0px))] lg:pb-36 lg:pt-[calc(9rem+var(--bar,0px))]">
          <div className="relative z-10 max-w-2xl">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-sea-200 ring-1 ring-white/20">
              <BadgeCheck size={16} aria-hidden /> Puerto Princesa, Palawan
            </p>
            <h1 className="text-4xl font-extrabold leading-tight text-white sm:text-5xl lg:text-6xl">
              {homepage.heroTitle || (
                <>
                  Discover Palawan with <span className="text-sea-300">{short}</span>
                </>
              )}
            </h1>
            <p className="mt-5 text-lg text-brand-100">
              {homepage.heroSubtitle ||
                'Day tours to the Underground River and beyond, with licensed guides, hotel pick-up and fees included. Reserve your seats online in minutes.'}
            </p>
            <Button to="/tours" size="lg" className="mt-8 shadow-xl">
              <Search size={18} aria-hidden /> Find tours
            </Button>
          </div>
          {/* Floats on the right on its own, so its size never changes the width or wrapping of the text */}
          <div className="absolute right-8 top-[calc(50%+var(--bar,0px)/2)] hidden -translate-y-1/2 xl:block">
            <HeroPhotoStack photos={heroPhotos} />
          </div>
        </Container>
      </section>

      {error ? (
        <Container className="my-16 rounded-2xl py-16 bg-white/60 backdrop-blur-md">
          <ErrorState error={error} onRetry={reload} />
        </Container>
      ) : (
        <>
          {/* Tours, Why choose us and Destinations sit on a frosted panel so they read easily over the photo */}
          {/* Tours */}
          <section className="bg-white/60 backdrop-blur-md py-16 sm:py-20">
            <Container>
              <SectionHeading
                eyebrow="Tour packages"
                title="Popular tours"
                subtitle="Hand-picked trips with everything you need already included."
                action={
                  <Button to="/tours" variant="outline">
                    All tours <ArrowRight size={16} aria-hidden />
                  </Button>
                }
              />
              {loading ? (
                <CardSkeletons />
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {tours?.map((t, i) => <TourCard key={t.id} tour={t} index={i} />)}
                </div>
              )}
            </Container>
          </section>

          {/* Why choose us */}
          {why.length > 0 && (
            <section className="bg-white/60 backdrop-blur-md py-16 sm:py-20">
              <Container>
                <SectionHeading eyebrow={`Why ${short}`} title="Travel with a local team you can trust" align="center" />
                <ul className="grid gap-3 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
                  {why.map((item) => (
                    <li key={item} className="flex items-start gap-3 rounded-2xl bg-sea-50 p-4 ring-1 ring-sea-100 sm:block sm:p-6">
                      <ShieldCheck className="shrink-0 text-sea-600 sm:mb-3" aria-hidden />
                      <p className="font-semibold text-brand-700">{item}</p>
                    </li>
                  ))}
                </ul>
              </Container>
            </section>
          )}

          {/* Destinations */}
          {(loading || data?.featuredDestinations?.length > 0) && (
            <section className="bg-white/60 backdrop-blur-md py-16 sm:py-20">
              <Container>
                <SectionHeading
                  eyebrow="Destinations"
                  title="Where we go"
                  action={
                    <Button to="/destinations" variant="outline">
                      All destinations <ArrowRight size={16} aria-hidden />
                    </Button>
                  }
                />
                {loading ? (
                  <CardSkeletons />
                ) : (
                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {data.featuredDestinations.map((d, i) => <DestinationCard key={d.id} destination={d} index={i} />)}
                  </div>
                )}
              </Container>
            </section>
          )}

          {/* How it works */}
          <section className="bg-brand-950/75 py-16 text-white backdrop-blur-sm sm:py-20">
            <Container>
              <div className="mb-10 text-center">
                <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-sea-300">How booking works</p>
                <h2 className="text-2xl font-bold text-white sm:text-3xl">Reserve now, pay us directly</h2>
                <p className="mx-auto mt-3 max-w-2xl text-brand-100">No card or e-wallet checkout on the website. Your seats are held while we review your reservation.</p>
              </div>
              {/* Phones: icon beside the text, so the four steps take less scrolling */}
              <ol className="grid gap-3 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="grid grid-cols-[auto_1fr] gap-x-4 rounded-2xl bg-white/5 p-5 ring-1 ring-white/10 sm:block sm:p-6">
                    <span className="row-span-2 flex h-11 w-11 items-center justify-center rounded-full bg-sea-400 text-brand-900 sm:mb-4">
                      <s.icon size={20} aria-hidden />
                    </span>
                    <p className="font-display font-semibold text-white">
                      {i + 1}. {s.title}
                    </p>
                    <p className="mt-1 text-sm text-brand-100 sm:mt-2">{s.text}</p>
                  </li>
                ))}
              </ol>
            </Container>
          </section>

          {/* Testimonials */}
          {data?.testimonials?.length > 0 && (
            <section className="bg-white/60 backdrop-blur-md py-16 sm:py-20">
              <Container>
                <SectionHeading eyebrow="Testimonials" title="What our guests say" align="center" />
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {data.testimonials.map((r) => (
                    <ReviewCard key={r.id} review={r} />
                  ))}
                </div>
              </Container>
            </section>
          )}

          {/* Closing call to action, in the same style as "How booking works" */}
          <HomeCta />
        </>
      )}
    </>
  )
}
