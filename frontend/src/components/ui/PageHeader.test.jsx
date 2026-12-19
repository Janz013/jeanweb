import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import PageHeader from './PageHeader'
import { SettingsContext } from '../../context/settings'
import { DEFAULT_HERO_PHOTOS } from '../../lib/heroPhotos'

const at = (value) =>
  render(
    <SettingsContext.Provider value={value}>
      <PageHeader eyebrow="Tour packages" title="Find your Palawan adventure" subtitle="Day tours" />
    </SettingsContext.Provider>,
  )
const photo = (c) => c.querySelector('img.banner-photo')?.getAttribute('src')

describe('PageHeader', () => {
  it('shows the title, and no photo until the settings have loaded', () => {
    const { container } = at({ settings: null, loading: true })
    expect(screen.getByRole('heading', { level: 1, name: 'Find your Palawan adventure' })).toBeInTheDocument()
    expect(photo(container)).toBeUndefined()
  })

  it('uses a built-in Palawan photo, the same one every visit', () => {
    const first = photo(at({ settings: {}, loading: false }).container)
    expect(DEFAULT_HERO_PHOTOS).toContain(first)
    expect(photo(at({ settings: {}, loading: false }).container)).toBe(first)
  })

  it('uses the background photos staff uploaded', () => {
    const url = 'https://res.cloudinary.com/demo/image/upload/v1/site/a.jpg'
    const { container } = at({ settings: { homepage: { heroBackgrounds: [url] } }, loading: false })
    expect(photo(container)).toBe('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1800,c_limit/v1/site/a.jpg')
  })
})
