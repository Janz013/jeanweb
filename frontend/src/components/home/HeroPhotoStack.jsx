import Photo from '../ui/Photo'

const CARDS = 5

/**
 * A fanned stack of photo cards for the home hero: the middle card in front, the others tilted behind it.
 * Uses the photos given (hero images, then tour and destination photos) and fills any gap with the illustrated
 * scenery, so it looks complete before photos are uploaded. Purely decorative.
 */
export default function HeroPhotoStack({ photos = [], className = '' }) {
  const unique = [...new Set(photos.filter(Boolean))].slice(0, CARDS)
  // Put real photos in the middle first (the front card), then outwards.
  const order = [2, 1, 3, 0, 4]
  const slots = Array.from({ length: CARDS }, () => null)
  unique.forEach((src, i) => {
    slots[order[i]] = src
  })

  return (
    <div className={`group relative h-[22rem] w-[32rem] [--spread:3.9rem] hover:[--spread:4.6rem] ${className}`} aria-hidden>
      {slots.map((src, i) => {
        const off = i - 2
        const depth = Math.abs(off)
        return (
          <div
            key={i}
            className="absolute left-1/2 top-1/2 h-[17.5rem] w-48 overflow-hidden rounded-2xl bg-brand-800 shadow-2xl ring-4 ring-white/90 transition-transform duration-500 ease-out motion-reduce:transition-none"
            style={{
              zIndex: 10 - depth,
              transform: `translate(-50%, -50%) translateX(calc(${off} * var(--spread))) translateY(${depth * 0.6}rem) rotate(${off * 7}deg) scale(${1 - depth * 0.09})`,
            }}
          >
            <Photo src={src} alt="" width={480} variant={i} className="h-full w-full" />
            {depth > 0 && <div className="absolute inset-0 bg-brand-950/15" />}
          </div>
        )
      })}
    </div>
  )
}
