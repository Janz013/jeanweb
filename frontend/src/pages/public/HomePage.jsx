import { ArrowRight, BadgeCheck, CalendarCheck, ClipboardList, Search, Wallet, ShieldCheck } from 'lucide-react'
import Container from '../../components/ui/Container'
import SectionHeading from '../../components/ui/SectionHeading'
import MoreList from '../../components/ui/MoreList'
import Button from '../../components/ui/Button'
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
  // Hero slideshow: photos staff uploaded in Settings → Home page, else the built-in Palawan photos.
  const backdrop = loading && !data ? null : (data?.settings?.homepage?.heroBackgrounds ?? []).map((h) => (typeof h === 'string' ? h : h?.url))
  const heroPhotos = [
    ...(data?.settings?.homepage?.heroImages ?? []).map((h) => (typeof h === 'string' ? h : h?.url)),
    ...(data?.popularTours ?? []).map((t) => t.coverImageUrl),
    ...(data?.featuredDestinations ?? []).map((d) => d.coverImageUrl),
  ]

  return (
    <>
      {/* Hero: text on blush, beside an arched photo slideshow */}
      <section className="relative overflow-hidden bg-gradient-to-br from-accent-100 via-brand-50 to-brand-100">
        <Container className="relative grid items-center gap-10 py-10 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:py-20">
          <div className="text-center lg:text-left">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-sea-700 shadow-sm">
              <BadgeCheck size={16} aria-hidden /> Puerto Princesa, Palawan
            </p>
            <h1 className="text-[2.6rem] font-bold leading-[1.08] text-brand-800 sm:text-6xl xl:text-7xl">
              Discover Palawan with <span className="italic text-accent-600">a local team</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-slate-600 sm:text-lg lg:mx-0">
              Day tours to the Underground River and beyond, with licensed guides, hotel pick-up and fees included. Reserve your tour online in minutes.
            </p>
            <Button to="/tours" size="lg" className="mt-7 shadow-lg shadow-accent-600/25">
              <Search size={18} aria-hidden /> Find tours
            </Button>
          </div>
          <HeroPhotoStack backdrop={backdrop} photos={heroPhotos} />
        </Container>
      </section>

      {error ? (
        <Container className="my-16 rounded-2xl bg-white py-16">
          <ErrorState error={error} onRetry={reload} />
        </Container>
      ) : (
        <>
          {/* Tours */}
          <section className="bg-white py-10 sm:py-20">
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
            <section className="bg-brand-50 py-10 sm:py-20">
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
            <section className="bg-white py-10 sm:py-20">
              <Container>
                <SectionHeading eyebrow="Why book with us" title="Travel with a local team you can trust" align="center" />
                <ul className="grid gap-2 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
                  {why.map((item) => (
                    <li key={item} className="flex items-start gap-3 rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-100 sm:block sm:p-6">
                      <ShieldCheck className="shrink-0 text-sea-600 sm:mb-3" aria-hidden />
                      <p className="font-semibold text-brand-700 max-sm:text-sm">{item}</p>
                    </li>
                  ))}
                </ul>
              </Container>
            </section>
          )}

          {/* How it works: four numbered steps joined by a line */}
          <section className="bg-gradient-to-b from-brand-50 to-accent-50 py-10 sm:py-20">
            <Container>
              <SectionHeading
                eyebrow="How booking works"
                title="Reserve now, pay us directly"
                subtitle="No card or e-wallet checkout on the website. Your spot is saved while we review your reservation."
                align="center"
              />
              <ol className="relative grid gap-5 sm:grid-cols-2 sm:gap-8 lg:grid-cols-4">
                <span className="absolute inset-x-[12%] top-8 hidden border-t-2 border-dashed border-accent-200 lg:block" aria-hidden />
                {STEPS.map((s, i) => (
                  <li key={s.title} className="relative grid grid-cols-[auto_1fr] gap-x-4 sm:block sm:text-center">
                    <span className="relative row-span-2 flex h-14 w-14 items-center justify-center rounded-full bg-accent-600 text-white ring-8 ring-white sm:mx-auto sm:mb-5 sm:h-16 sm:w-16">
                      <s.icon size={24} aria-hidden />
                    </span>
                    <p className="font-display text-lg font-bold text-brand-700">
                      {i + 1}. {s.title}
                    </p>
                    <p className="mt-1 text-sm text-slate-600 sm:mt-2">{s.text}</p>
                  </li>
                ))}
              </ol>
            </Container>
          </section>

          {/* Testimonials */}
          {data?.testimonials?.length > 0 && (
            <section className="bg-white py-10 sm:py-20">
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
