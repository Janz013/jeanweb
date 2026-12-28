import { ArrowRight, BadgeCheck, CalendarCheck, ClipboardList, Search, Wallet, ShieldCheck } from 'lucide-react'
import Container from '../../components/ui/Container'
import SectionHeading from '../../components/ui/SectionHeading'
import MoreList from '../../components/ui/MoreList'
import Button from '../../components/ui/Button'
import HeroBackdrop from '../../components/home/HeroBackdrop'
import HeroPhotoStack from '../../components/home/HeroPhotoStack'
import HomeCta from '../../components/home/HomeCta'
import { CardSkeletons, ErrorState } from '../../components/ui/States'
import TourCarousel from '../../components/catalogue/TourCarousel'
import DestinationCard from '../../components/catalogue/DestinationCard'
import ReviewCard from '../../components/catalogue/ReviewCard'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'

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
  const why = about?.whyChooseUs?.length ? about.whyChooseUs : []
  // The most-availed tours (featured ones first among tours booked equally often).
  const tours = data?.popularTours
  // Background slideshow: photos staff uploaded in Settings → Home page, else the built-in Palawan photos.
  const backdrop = loading && !data ? null : (data?.settings?.homepage?.heroBackgrounds ?? []).map((h) => (typeof h === 'string' ? h : h?.url))
  const heroPhotos = [
    ...(data?.settings?.homepage?.heroImages ?? []).map((h) => (typeof h === 'string' ? h : h?.url)),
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
        <Container className="relative pb-12 pt-[calc(5rem+var(--bar,0px))] sm:pb-28 sm:pt-[calc(7rem+var(--bar,0px))] lg:pb-36 lg:pt-[calc(9rem+var(--bar,0px))]">
          <div className="relative z-10 max-w-2xl">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-sea-200 ring-1 ring-white/20">
              <BadgeCheck size={16} aria-hidden /> Puerto Princesa, Palawan
            </p>
            <h1 className="text-4xl font-extrabold leading-tight text-white sm:text-5xl lg:text-6xl">
              Discover Palawan with <span className="text-sea-300">a local team</span>
            </h1>
            <p className="mt-4 text-brand-100 sm:mt-5 sm:text-lg">
              Day tours to the Underground River and beyond, with licensed guides, hotel pick-up and fees included. Reserve your tour online in minutes.
            </p>
            <Button to="/tours" size="lg" className="mt-6 shadow-xl sm:mt-8">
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
          {/* Tours, Destinations and Why choose us sit on a frosted panel so they read easily over the photo */}
          {/* Tours */}
          <section className="bg-white/60 backdrop-blur-md py-8 sm:py-20">
            <Container>
              <SectionHeading
                eyebrow="Tour packages"
                title="Popular tours"
                subtitle="Our most-booked trips, with everything you need already included."
                action={
                  <Button to="/tours" variant="outline">
                    All tours <ArrowRight size={16} aria-hidden />
                  </Button>
                }
              />
              {loading ? (
                <CardSkeletons />
              ) : (
                tours?.length > 0 && <TourCarousel tours={tours} label="Popular tours" />
              )}
            </Container>
          </section>

          {/* Destinations */}
          {(loading || data?.featuredDestinations?.length > 0) && (
            <section className="bg-white/60 backdrop-blur-md py-8 sm:py-20">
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
                  // Phones: one row to swipe, instead of a tall stack of photos.
                  <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:p-0 lg:grid-cols-3">
                    {data.featuredDestinations.map((d, i) => (
                      <li key={d.id} className="w-[78%] shrink-0 snap-start sm:w-auto">
                        <DestinationCard destination={d} index={i} />
                      </li>
                    ))}
                  </ul>
                )}
              </Container>
            </section>
          )}

          {/* Why choose us */}
          {why.length > 0 && (
            <section className="bg-white/60 backdrop-blur-md py-8 sm:py-20">
              <Container>
                <SectionHeading eyebrow="Why book with us" title="Travel with a local team you can trust" align="center" />
                <ul className="grid gap-2 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
                  {why.map((item) => (
                    <li key={item} className="flex items-start gap-3 rounded-2xl bg-sea-50 p-3 ring-1 ring-sea-100 sm:block sm:p-6">
                      <ShieldCheck className="shrink-0 text-sea-600 sm:mb-3" aria-hidden />
                      <p className="font-semibold text-brand-700 max-sm:text-sm">{item}</p>
                    </li>
                  ))}
                </ul>
              </Container>
            </section>
          )}

          {/* How it works */}
          <section className="bg-brand-950/75 py-8 text-white backdrop-blur-sm sm:py-20">
            <Container>
              <div className="mb-5 text-center sm:mb-10">
                <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-sea-300">How booking works</p>
                <h2 className="text-2xl font-bold text-white sm:text-3xl">Reserve now, pay us directly</h2>
                <p className="mx-auto mt-2 max-w-2xl sm:mt-3 text-brand-100">No card or e-wallet checkout on the website. Your spot is saved while we review your reservation.</p>
              </div>
              {/* Phones: icon beside the text, so the four steps take less scrolling */}
              <ol className="grid gap-2 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="grid grid-cols-[auto_1fr] gap-x-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10 sm:block sm:gap-x-4 sm:p-6">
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
            <section className="bg-white/60 backdrop-blur-md py-8 sm:py-20">
              <Container>
                <SectionHeading eyebrow="Testimonials" title="What our guests say" align="center" />
                <MoreList items={data.testimonials} limit={3} noun="reviews" className="grid gap-3 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
                  {(r) => <ReviewCard review={r} />}
                </MoreList>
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
