import { Link } from 'react-router-dom'
import { ArrowRight, Compass, MessageCircle, SearchCheck } from 'lucide-react'
import Container from '../ui/Container'

const ACTIONS = [
  { to: '/tours', icon: Compass, title: 'Browse tours', text: 'See every package, its inclusions and the open departure dates.', cta: 'Find your tour' },
  { to: '/bookings/track', icon: SearchCheck, title: 'Track your booking', text: 'Already reserved? Check its status, payments and pick-up time.', cta: 'Track booking' },
  { to: '/contact', icon: MessageCircle, title: 'Ask a question', text: 'Group trip or special request? Message us and we will reply by email.', cta: 'Contact us' },
]

/**
 * Closing call to action on the home page, styled like "How booking works": a dark see-through band over
 * the page photo, a centred heading, and frosted cards (here each card is a link).
 */
export default function HomeCta() {
  return (
    <section className="border-t border-white/10 bg-brand-950/75 py-8 text-white backdrop-blur-sm sm:py-20">
      <Container>
        <div className="mb-5 text-center sm:mb-10">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-sea-300">Plan your trip</p>
          <h2 className="text-2xl font-bold text-white sm:text-3xl">Ready for the Underground River?</h2>
          <p className="mx-auto mt-2 max-w-2xl sm:mt-3 text-brand-100">Pick a date, reserve your tour, and we will take care of the rest.</p>
        </div>
        <ul className="grid gap-2 sm:gap-6 md:grid-cols-3">
          {ACTIONS.map((a) => (
            <li key={a.to}>
              <Link
                to={a.to}
                className="group grid h-full grid-cols-[auto_1fr] gap-x-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10 sm:gap-x-4 transition hover:-translate-y-0.5 hover:bg-white/10 hover:ring-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sea-300 sm:p-6 md:flex md:flex-col"
              >
                <span className="row-span-3 flex h-11 w-11 items-center justify-center rounded-full bg-sea-400 text-brand-900 md:mb-4">
                  <a.icon size={20} aria-hidden />
                </span>
                <span className="font-display font-semibold text-white">{a.title}</span>
                <span className="mt-1 flex-1 text-sm text-brand-100 md:mt-2">{a.text}</span>
                <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-300 md:mt-4">
                  {a.cta} <ArrowRight size={16} className="transition group-hover:translate-x-1" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  )
}
