import Container from './Container'
import { HangingWaves, Pearls, Sea, SolidWaves } from '../sea/SeaParts'
import SeaDecor from '../sea/SeaDecor'
import { useSettings } from '../../context/settings'
import { imageUrl } from '../../lib/format'
import { DEFAULT_HERO_PHOTOS } from '../../lib/heroPhotos'

const PEARLS = [[3, 18, 19, 4, 16], [16, 11, 15, 9, -14], [33, 14, 21, 1, 16], [48, 18, 18, 12, -14]]
const SCENES = ['banner0', 'banner1', 'banner2']

/** Same text, same photo: each page keeps its own picture from visit to visit. */
function pick(list, key) {
  let h = 0
  for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return list[h % list.length]
}

/**
 * Banner at the top of inner pages: the title on blush, beside a Palawan photo with a rounded edge (one of the
 * home page photos staff uploaded, else a built-in one) that drifts very slowly. It ends in a ribbon of waves,
 * with a few drawings of sea life (each page keeps its own).
 */
export default function PageHeader({ eyebrow, title, subtitle, children }) {
  const { settings, loading } = useSettings()
  const uploaded = (settings?.homepage?.heroBackgrounds ?? []).filter((u) => typeof u === 'string' && u)
  // Wait for the settings, so a built-in photo is not fetched only to be swapped for an uploaded one.
  const photo = loading && !settings ? null : pick(uploaded.length ? uploaded : DEFAULT_HERO_PHOTOS, eyebrow || title)

  return (
    <>
      <section className="relative overflow-clip bg-gradient-to-br from-accent-100 via-brand-50 to-brand-100">
        <div className="absolute inset-y-0 right-0 hidden w-[46%] overflow-hidden rounded-l-full bg-brand-200 ring-8 ring-white/70 md:block">
          {photo && <img src={imageUrl(photo, 1800)} alt="" aria-hidden="true" decoding="async" className="banner-photo h-full w-full object-cover" />}
        </div>
        <Sea className="inset-0 [--sea-wave-height:clamp(2.25rem,4vw,3.75rem)]">
          <Pearls items={PEARLS} />
          <SolidWaves />
        </Sea>
        <SeaDecor scene={pick(SCENES, eyebrow || title)} />
        <Container className="relative pb-16 pt-8 sm:pb-24 sm:pt-14">
          <div className="md:max-w-[50%] md:pr-6">
            {eyebrow && <p className="mb-3 inline-block rounded-full bg-white px-3 py-1 text-xs font-semibold text-sea-600 shadow-sm">{eyebrow}</p>}
            <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{title}</h1>
            {subtitle && <p className="mt-3 text-sm text-slate-600 sm:text-base">{subtitle}</p>}
            {children}
          </div>
        </Container>
      </section>
      <HangingWaves />
    </>
  )
}
