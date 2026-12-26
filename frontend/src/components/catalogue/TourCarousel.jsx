import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import TourCard from './TourCard'

// How wide each card is: on phones most of the screen, so the next card peeks in and shows there is more.
const FULL = 'w-[82%] sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)] xl:w-[calc((100%-3.75rem)/4)]'
// Next to the filter column (Tour Packages page): fewer cards per view.
const NARROW = 'w-[82%] sm:w-[calc((100%-1.25rem)/2)] xl:w-[calc((100%-2.5rem)/3)]'

/**
 * One row of tour cards that slides sideways: swipe or scroll on touch, arrow buttons on larger screens.
 * `narrow` for a row beside the filters; `startIndex` keeps the fallback photos varied across rows.
 */
export default function TourCarousel({ tours, label = 'Tours', narrow = false, startIndex = 0 }) {
  const track = useRef(null)
  const [ends, setEnds] = useState({ start: true, end: true })

  const measure = useCallback(() => {
    const el = track.current
    if (!el) return
    const next = { start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 }
    setEnds((e) => (e.start === next.start && e.end === next.end ? e : next))
  }, [])

  useEffect(() => {
    const el = track.current
    if (!el) return undefined
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, tours])

  const slide = (dir) => {
    const el = track.current
    if (!el) return
    const card = el.firstElementChild
    const step = card ? card.getBoundingClientRect().width + 20 : el.clientWidth * 0.8
    el.scrollBy({ left: dir * step, behavior: 'smooth' })
  }

  const arrow = 'absolute top-[28%] z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-primary-800 shadow-lg ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-0 sm:flex'

  return (
    <div className="relative" role="region" aria-roledescription="carousel" aria-label={label}>
      <button type="button" className={`${arrow} -left-3 lg:-left-5`} onClick={() => slide(-1)} disabled={ends.start} aria-label="Previous tours">
        <ChevronLeft size={22} aria-hidden />
      </button>
      <ul
        ref={track}
        onScroll={measure}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-5 overflow-x-auto scroll-smooth px-4 pb-4 pt-1 sm:scroll-px-0 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {tours.map((t, i) => (
          <li key={t.id} className={`flex shrink-0 snap-start ${narrow ? NARROW : FULL}`}>
            <div className="flex w-full flex-col [&>article]:flex-1">
              <TourCard tour={t} index={startIndex + i} />
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className={`${arrow} -right-3 lg:-right-5`} onClick={() => slide(1)} disabled={ends.end} aria-label="More tours">
        <ChevronRight size={22} aria-hidden />
      </button>
    </div>
  )
}
