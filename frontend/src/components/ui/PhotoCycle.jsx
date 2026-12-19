import { useEffect, useState } from 'react'
import { imageUrl } from '../../lib/format'
import Photo from './Photo'

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/**
 * A card photo that slowly cycles through several pictures (fade + gentle zoom, like the home page
 * background). `offset` (ms) staggers neighbouring cards so they don't all change at the same moment.
 * With one photo it is a plain photo; with none, the illustrated scenery. Decorative: the card's text
 * says what it is.
 */
export default function PhotoCycle({ photos = [], width = 720, interval = 5000, offset = 0, variant = 0, className = '' }) {
  const slides = [...new Set(photos.filter(Boolean))]
  const count = slides.length
  // `loaded`: photos put on the page so far. The next one is mounted a step ahead so it has loaded
  // by the time it fades in; shown ones stay mounted so the cross-fade back to the first works.
  const [{ index, loaded }, setShow] = useState({ index: 0, loaded: 1 })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (count < 2) return undefined
    const t = setTimeout(() => setReady(true), 60)
    return () => clearTimeout(t)
  }, [count])

  useEffect(() => {
    if (count < 2 || reducedMotion()) return undefined
    let timer
    const next = () => setShow((s) => {
      const i = (s.index + 1) % count
      return { index: i, loaded: Math.max(s.loaded, i + 2) }
    })
    // Load the second photo early, then start the rotation after this card's own delay.
    const start = setTimeout(() => {
      setShow((s) => ({ ...s, loaded: Math.max(s.loaded, 2) }))
      timer = setInterval(next, interval)
    }, offset)
    return () => {
      clearTimeout(start)
      clearInterval(timer)
    }
  }, [count, interval, offset])

  if (count < 2) return <Photo src={slides[0]} alt="" variant={variant} width={width} className={className} />

  const active = index % count
  return (
    <div className={`overflow-hidden bg-brand-900 ${className}`} aria-hidden="true">
      {slides.slice(0, Math.min(count, loaded)).map((src, i) => (
        <img
          key={src}
          src={imageUrl(src, width)}
          alt=""
          loading="lazy"
          decoding="async"
          className={`hero-slide absolute inset-0 h-full w-full object-cover ${ready && i === active ? 'is-active' : ''} ${i % 2 ? 'hero-slide-alt' : ''}`}
        />
      ))}
    </div>
  )
}
