/**
 * The agency's name and logo, from Website settings → Business. Each agency sets its own; until then the
 * neutral placeholders below are shown.
 */
export const DEFAULT_NAME = 'Your Travel Agency'
export const DEFAULT_MARK = '/favicon.svg'

/** Full business name, e.g. "Sunrise Palawan Travel and Tours Services". */
export function brandName(settings) {
  return settings?.company?.name || DEFAULT_NAME
}

/** Short name for tight spots (staff sidebar, headings), e.g. "Sunrise Palawan". */
export function brandShort(settings) {
  return settings?.company?.shortName || settings?.company?.name || DEFAULT_NAME
}

/** Wide logo for the top bar, or null when none was uploaded (then the square mark and name are shown). */
export function brandLogo(settings) {
  return settings?.branding?.logoUrl || null
}

/** Square logo (sidebar, footer, About page), falling back to the wide logo, then the neutral mark. */
export function brandMark(settings) {
  return settings?.branding?.logoSquareUrl || settings?.branding?.logoUrl || DEFAULT_MARK
}
