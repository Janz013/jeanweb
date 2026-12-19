import { useEffect, useState } from 'react'
import { imageUrl } from '../../lib/format'
import { DEFAULT_HERO_PHOTOS } from '../../lib/heroPhotos'

const SHOW_MS = 7000

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/**
 * Full-bleed photo slideshow behind the home hero: each photo slowly zooms (a "Ken Burns" drift) and
 * cross-fades into the next. A photo is only fetched shortly before it is shown, so the first visit stays
 * light. Holds on the first photo for visitors who ask for reduced motion. Purely decorative.
 */
export default function HeroBackdrop({ photos, className = '' }) {
  // `photos` is null while the home page data is loading: show the plain backdrop colour until we know
  // whether staff uploaded their own, so the built-in photos are not downloaded for nothing.
  const list = [...new Set((photos ?? []).filter(Boolean))]
  const slides = photos == null ? [] : list.length ? list : DEFAULT_HERO_PHOTOS
  // `loaded`: how many photos are on the page so far. The next one is mounted a step ahead, so it has
  // loaded by the time it fades in, and photos stay mounted once shown so the cross-fade back works.
  const [{ index, loaded }, setShow] = useState({ index: 0, loaded: 2 })
  const [ready, setReady] = useState(false) // set a moment after mount, so the first photo fades in and zooms too

  const count = slides.length
  const active = count ? index % count : 0
  useEffect(() => {
    if (!count) return undefined
    const t = setTimeout(() => setReady(true), 60)
    return () => clearTimeout(t)
  }, [count])

  useEffect(() => {
    if (count < 2 || reducedMotion()) return undefined
    const t = setInterval(() => setShow((s) => {
      const next = (s.index + 1) % count
      return { index: next, loaded: Math.max(s.loaded, next + 2) }
    }), SHOW_MS)
    return () => clearInterval(t)
  }, [count])

  return (
    <div className={`overflow-hidden bg-brand-900 ${className}`} aria-hidden="true">
      {slides.slice(0, Math.min(count, loaded)).map((src, i) => (
        <img
          key={src}
          src={imageUrl(src, 1800)}
          alt=""
          decoding="async"
          fetchPriority={i === 0 ? 'high' : 'low'}
          className={`hero-slide absolute inset-0 h-full w-full object-cover ${ready && i === active ? 'is-active' : ''} ${i % 2 ? 'hero-slide-alt' : ''}`}
        />
      ))}
    </div>
  )
}
