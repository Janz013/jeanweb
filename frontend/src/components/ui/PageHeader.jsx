import Container from './Container'
import { useSettings } from '../../context/settings'
import { imageUrl } from '../../lib/format'
import { DEFAULT_HERO_PHOTOS } from '../../lib/heroPhotos'

/** Same text, same photo: each page keeps its own picture from visit to visit. */
function pick(list, key) {
  let h = 0
  for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return list[h % list.length]
}

/**
 * Banner at the top of inner pages: a Palawan photo (the home page background photos staff uploaded,
 * else the built-in ones) drifting very slowly, shaded navy so the white text reads on any picture.
 */
export default function PageHeader({ eyebrow, title, subtitle, children }) {
  const { settings, loading } = useSettings()
  const uploaded = (settings?.homepage?.heroBackgrounds ?? []).filter((u) => typeof u === 'string' && u)
  // Wait for the settings, so a built-in photo is not fetched only to be swapped for an uploaded one.
  const photo = loading && !settings ? null : pick(uploaded.length ? uploaded : DEFAULT_HERO_PHOTOS, eyebrow || title)

  return (
    <section className="relative overflow-hidden bg-brand-800 text-white">
      {photo && <img src={imageUrl(photo, 1800)} alt="" aria-hidden="true" decoding="async" className="banner-photo absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-r from-brand-950/90 via-brand-900/70 to-brand-900/35" />
      <Container className="relative pb-7 pt-[calc(1.75rem+var(--bar,0px))] sm:pb-9 sm:pt-[calc(2.25rem+var(--bar,0px))]">
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-sea-300">{eyebrow}</p>}
        <h1 className="max-w-3xl text-2xl font-extrabold text-white sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-brand-100 sm:text-base">{subtitle}</p>}
        {children}
      </Container>
    </section>
  )
}
