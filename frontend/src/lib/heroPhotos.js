/**
 * Built-in Palawan photos, used until staff upload their own in Settings → Home page.
 * Free to use under the Unsplash License (https://unsplash.com/license), bundled in /public/hero:
 *  1. El Nido town and bay: Eibner Saliba (unsplash.com/photos/3T9dDY0WqDI)
 *  2. El Nido lagoons from above: Jared Rice (unsplash.com/photos/2q8Pu72qHEY)
 *  3. Coron islands and boats: Florian Delée (unsplash.com/photos/N7DQsSuByOY)
 *  4. Coron, Kayangan Lake: Florian Delée (unsplash.com/photos/9bmkwiFUV6o)
 *  5. Coron, boats in the lagoon: Florian Delée (unsplash.com/photos/gK795m7I40Y)
 */
export const DEFAULT_HERO_PHOTOS = [1, 2, 3, 4, 5].map((n) => `/hero/palawan-${n}.webp`)
