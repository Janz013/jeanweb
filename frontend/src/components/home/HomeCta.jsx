import { Link } from 'react-router-dom'
import { ArrowRight, Compass, MessageCircle, SearchCheck } from 'lucide-react'
import Container from '../ui/Container'
import Reveal from '../ui/Reveal'
import SeaDecor from '../sea/SeaDecor'
import { PanelWaves, Pearls, Sea } from '../sea/SeaParts'

const PEARLS = [[3, 22, 17, 4, 18], [14, 12, 14, 9, -14], [31, 16, 19, 1, 20], [52, 12, 15, 12, -16], [69, 20, 21, 6, 18], [86, 13, 16, 10, -16], [95, 24, 18, 2, -20]]

const ACTIONS = [
  { to: '/tours', icon: Compass, title: 'Plan a day out', text: 'Compare our tours, check what each one includes and find an open date.', cta: 'Compare tours' },
  { to: '/bookings/track', icon: SearchCheck, title: 'Look up a reservation', text: 'See if it is confirmed, what you have paid and when we will pick you up.', cta: 'Open my reservation' },
  { to: '/contact', icon: MessageCircle, title: 'Talk to us first', text: 'Coming with a big group, or planning something special? Tell us and we will email you back.', cta: 'Send a message' },
]

/** Closing call to action on the home page: a pink panel with a heading and three link cards. */
export default function HomeCta() {
  return (
    <section className="relative -mt-px bg-white py-10 sm:py-20">
      <Container>
        <Reveal className="relative overflow-clip rounded-[2rem] bg-gradient-to-br from-accent-600 to-brand-700 p-5 sm:rounded-[3rem] sm:p-12">
          <Sea className="inset-0">
            <Pearls items={PEARLS} />
            <PanelWaves />
          </Sea>
          <SeaDecor scene="panel" />
          <div className="relative mb-6 text-center sm:mb-10">
            <h2 className="text-[1.7rem] font-bold leading-tight text-white sm:text-4xl">Your Palawan story starts here</h2>
            <p className="mx-auto mt-3 max-w-2xl text-white">Choose a tour, check on a trip you have reserved, or ask us anything before you decide.</p>
          </div>
          <ul className="relative grid gap-3 sm:gap-5 md:grid-cols-3">
            {ACTIONS.map((a, i) => (
              <Reveal as="li" key={a.to} delay={150 + i * 120}>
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
              </Reveal>
            ))}
          </ul>
        </Reveal>
      </Container>
    </section>
  )
}
