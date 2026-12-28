import { ArrowRight, BadgeCheck, CalendarCheck, ClipboardList, Search, Wallet, ShieldCheck } from 'lucide-react'
import Container from '../../components/ui/Container'
import SectionHeading from '../../components/ui/SectionHeading'
import Reveal from '../../components/ui/Reveal'
import MoreList from '../../components/ui/MoreList'
import Button from '../../components/ui/Button'
import HeroPhotoStack from '../../components/home/HeroPhotoStack'
import HeroSea from '../../components/home/HeroSea'
import SectionSea from '../../components/home/SectionSea'
import SeaDecor from '../../components/home/SeaDecor'
import { WaveEdge } from '../../components/home/SeaParts'
import HomeCta from '../../components/home/HomeCta'
import { CardSkeletons, ErrorState } from '../../components/ui/States'
import TourCarousel from '../../components/catalogue/TourCarousel'
import DestinationCard from '../../components/catalogue/DestinationCard'
import ReviewCard from '../../components/catalogue/ReviewCard'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'

const STEPS = [
  { icon: Search, title: 'Find your day', text: 'Open a tour you like and choose from its available dates.' },
  { icon: ClipboardList, title: 'Tell us who is coming', text: 'Add your guests and send the reservation. There is nothing to pay yet.' },
  { icon: CalendarCheck, title: 'Watch your inbox', text: 'We check the details and email you once your trip is confirmed.' },
  { icon: Wallet, title: 'Pay, then pack', text: 'Settle with our team by GCash, Maya, bank transfer or cash.' },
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
      {/* Hero: text beside an arched photo slideshow, over drifting glows, pearls and waves */}
      <section className="relative overflow-clip bg-gradient-to-br from-accent-100 via-brand-50 to-brand-100">
        <HeroSea />
        <SeaDecor scene="hero" />
        <Container className="relative grid items-center gap-10 pb-28 pt-10 sm:pb-36 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pb-40 lg:pt-20">
          <div className="text-center lg:text-left">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-sea-700 shadow-sm">
              <BadgeCheck size={16} aria-hidden /> Based in Puerto Princesa
            </p>
            <h1 className="text-[2.6rem] font-bold leading-[1.08] text-brand-800 sm:text-6xl xl:text-7xl">
              Come find Palawan’s <span className="italic text-accent-600">hidden pearls</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-slate-600 sm:text-lg lg:mx-0">
              Drift through the Underground River, then see what else is waiting around the city. We fetch you from your hotel, bring a licensed guide and take care of the fees.
            </p>
            <Button to="/tours" size="lg" className="mt-7 shadow-lg shadow-accent-600/25">
              See our tours <ArrowRight size={18} aria-hidden />
            </Button>
          </div>
          <HeroPhotoStack backdrop={backdrop} photos={heroPhotos} />
        </Container>
      </section>

      {error ? (
        <section className="relative -mt-px bg-white py-16">
          <Container>
            <ErrorState error={error} onRetry={reload} />
          </Container>
        </section>
      ) : (
        <>
          {/* Tours */}
          <section className="relative -mt-px overflow-clip bg-white py-10 sm:py-20">
            <SectionSea />
            <SeaDecor scene="tours" />
            <Container className="relative">
              <Reveal>
                <SectionHeading
                  eyebrow="Most reserved"
                  title="Guest favorites"
                  subtitle="The trips our guests choose most. Open one to see what is included and when it runs."
                  action={
                    <Button to="/tours" variant="outline">
                      See every tour <ArrowRight size={16} aria-hidden />
                    </Button>
                  }
                />
              </Reveal>
              {loading ? (
                <CardSkeletons />
              ) : (
                tours?.length > 0 && (
                  <Reveal delay={120}>
                    <TourCarousel tours={tours} label="Guest favorites" />
                  </Reveal>
                )
              )}
            </Container>
          </section>

          {/* Destinations */}
          {(loading || data?.featuredDestinations?.length > 0) && (
            <section className="relative overflow-clip bg-brand-50 py-20 sm:py-32">
              <SectionSea look={1} />
              <SeaDecor scene="destinations" />
              <WaveEdge side="top" />
              {why.length > 0 && <WaveEdge />}
              <Container className="relative">
                <Reveal>
                  <SectionHeading
                    eyebrow="Around Palawan"
                    title="Places worth the trip"
                    action={
                      <Button to="/destinations" variant="outline">
                        See every place <ArrowRight size={16} aria-hidden />
                      </Button>
                    }
                  />
                </Reveal>
                {loading ? (
                  <CardSkeletons />
                ) : (
                  // Phones: one row to swipe, instead of a tall stack of photos.
                  <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:p-0 lg:grid-cols-3">
                    {data.featuredDestinations.map((d, i) => (
                      <Reveal as="li" key={d.id} delay={(i % 3) * 120} className="w-[78%] shrink-0 snap-start sm:w-auto">
                        <DestinationCard destination={d} index={i} />
                      </Reveal>
                    ))}
                  </ul>
                )}
              </Container>
            </section>
          )}

          {/* Why choose us */}
          {why.length > 0 && (
            <section className="relative -mt-px overflow-clip bg-white py-10 sm:py-20">
              <SectionSea />
              <SeaDecor scene="why" />
              <Container className="relative">
                <Reveal>
                  <SectionHeading eyebrow="Why East Jeanna" title="You enjoy the day, we handle the details" align="center" />
                </Reveal>
                <ul className="grid gap-2 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
                  {why.map((item, i) => (
                    <Reveal as="li" key={item} delay={i * 100} className="flex items-start gap-3 rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-100 sm:block sm:p-6">
                      <ShieldCheck className="shrink-0 text-sea-600 sm:mb-3" aria-hidden />
                      <p className="font-semibold text-brand-700 max-sm:text-sm">{item}</p>
                    </Reveal>
                  ))}
                </ul>
              </Container>
            </section>
          )}

          {/* How it works: four numbered steps joined by a line */}
          <section className="relative overflow-clip bg-gradient-to-b from-brand-50 to-accent-50 py-20 sm:py-32">
            <SectionSea look={1} />
            <SeaDecor scene="steps" />
            {(why.length > 0 || !data?.featuredDestinations?.length) && <WaveEdge side="top" />}
            <WaveEdge />
            <Container className="relative">
              <Reveal>
                <SectionHeading
                  eyebrow="Four easy steps"
                  title="From picking a date to packing a bag"
                  subtitle="There is no online checkout. We hold your spot while we look over your reservation, and you pay our team directly."
                  align="center"
                />
              </Reveal>
              <ol className="relative grid gap-5 sm:grid-cols-2 sm:gap-8 lg:grid-cols-4">
                <li className="absolute inset-x-[12%] top-8 hidden border-t-2 border-dashed border-accent-300 lg:block" aria-hidden role="presentation">
                  <span className="step-pearl"><span className="sea-pearl" /></span>
                </li>
                {STEPS.map((s, i) => (
                  <Reveal as="li" key={s.title} delay={i * 130} className="relative grid grid-cols-[auto_1fr] gap-x-4 sm:block sm:text-center">
                    <span className="relative row-span-2 flex h-14 w-14 items-center justify-center rounded-full bg-accent-600 text-white ring-8 ring-white sm:mx-auto sm:mb-5 sm:h-16 sm:w-16">
                      <span className="step-ripple" style={{ animationDelay: `${i * 2.7}s` }} aria-hidden />
                      <s.icon size={24} className="relative" aria-hidden />
                    </span>
                    <p className="font-display text-lg font-bold text-brand-700">
                      {i + 1}. {s.title}
                    </p>
                    <p className="mt-1 text-sm text-slate-600 sm:mt-2">{s.text}</p>
                  </Reveal>
                ))}
              </ol>
            </Container>
          </section>

          {/* Testimonials */}
          {data?.testimonials?.length > 0 && (
            <section className="relative -mt-px overflow-clip bg-white py-10 sm:py-20">
              <SectionSea />
              <SeaDecor scene="reviews" />
              <Container className="relative">
                <Reveal>
                  <SectionHeading eyebrow="Guest stories" title="Straight from our travelers" align="center" />
                </Reveal>
                <MoreList items={data.testimonials} limit={3} noun="reviews" className="grid gap-3 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
                  {(r) => (
                    <Reveal className="h-full">
                      <ReviewCard review={r} />
                    </Reveal>
                  )}
                </MoreList>
              </Container>
            </section>
          )}

          {/* Closing call to action, in the same style as the booking steps */}
          <HomeCta />
        </>
      )}
    </>
  )
}
