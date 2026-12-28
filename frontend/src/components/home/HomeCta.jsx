import { Link } from 'react-router-dom'
import { ArrowRight, Compass, MessageCircle, SearchCheck } from 'lucide-react'
import Container from '../ui/Container'

const ACTIONS = [
  { to: '/tours', icon: Compass, title: 'Browse tours', text: 'See every package, its inclusions and the open departure dates.', cta: 'Find your tour' },
  { to: '/bookings/track', icon: SearchCheck, title: 'Track your booking', text: 'Already reserved? Check its status, payments and pick-up time.', cta: 'Track booking' },
  { to: '/contact', icon: MessageCircle, title: 'Ask a question', text: 'Group trip or special request? Message us and we will reply by email.', cta: 'Contact us' },
]

/** Closing call to action on the home page: a pink panel with a heading and three link cards. */
export default function HomeCta() {
  return (
    <section className="bg-white py-10 sm:py-20">
      <Container>
        <div className="rounded-[2rem] bg-gradient-to-br from-accent-600 to-brand-700 p-5 sm:rounded-[3rem] sm:p-12">
          <div className="mb-6 text-center sm:mb-10">
            <h2 className="text-[1.7rem] font-bold leading-tight text-white sm:text-4xl">Ready for the Underground River?</h2>
            <p className="mx-auto mt-3 max-w-2xl text-white">Pick a date, reserve your tour, and we will take care of the rest.</p>
          </div>
          <ul className="grid gap-3 sm:gap-5 md:grid-cols-3">
            {ACTIONS.map((a) => (
              <li key={a.to}>
                <Link
                  to={a.to}
                  className="group flex h-full flex-col rounded-2xl bg-white p-5 transition hover:-translate-y-1 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:p-6"
                >
                  <span className="flex items-center gap-3 font-display text-lg font-bold text-brand-700">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-100 text-accent-700">
                      <a.icon size={20} aria-hidden />
                    </span>
                    {a.title}
                  </span>
                  <span className="mt-3 flex-1 text-sm text-slate-600">{a.text}</span>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-700">
                    {a.cta} <ArrowRight size={16} className="transition group-hover:translate-x-1" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  )
}
