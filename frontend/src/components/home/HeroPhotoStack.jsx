import PhotoCycle from '../ui/PhotoCycle'
import HeroBackdrop from './HeroBackdrop'
import { DEFAULT_HERO_PHOTOS } from '../../lib/heroPhotos'

/**
 * The home hero's picture: an arched window with the photo slideshow, and two small frames beside it that cycle
 * through the hero images, tour and destination photos (the built-in photos until there are any).
 * `backdrop` is null while the page is loading. Purely decorative.
 */
export default function HeroPhotoStack({ backdrop, photos = [], className = '' }) {
  const unique = [...new Set(photos.filter(Boolean))]
  const list = backdrop === null ? [] : unique.length ? unique : DEFAULT_HERO_PHOTOS.slice(2)
  const [left, right] = [0, 1].map((side) => list.filter((_, i) => i % 2 === side))

  return (
    <div className={`relative mx-auto w-full max-w-[19rem] sm:max-w-md ${className}`} aria-hidden>
      <div className="absolute -inset-x-6 bottom-0 top-1/4 rounded-full bg-accent-200/60 blur-2xl" />
      <HeroBackdrop photos={backdrop} className="relative mx-auto aspect-[4/5] w-[78%] [border-radius:50%_50%_1.75rem_1.75rem/40%_40%_1.75rem_1.75rem] shadow-2xl shadow-brand-900/25 ring-8 ring-white" />
      <div className="absolute -left-1 bottom-8 aspect-square w-[34%] overflow-hidden rounded-full bg-brand-200 shadow-xl ring-[6px] ring-white">
        <PhotoCycle photos={left} width={480} variant={1} interval={6000} className="absolute inset-0 h-full w-full" />
      </div>
      <div className="absolute -right-1 top-[30%] aspect-[3/4] w-[29%] overflow-hidden rounded-full bg-brand-200 shadow-xl ring-[6px] ring-white">
        <PhotoCycle photos={right.length ? right : left} width={480} variant={2} interval={6000} offset={2500} className="absolute inset-0 h-full w-full" />
      </div>
    </div>
  )
}
