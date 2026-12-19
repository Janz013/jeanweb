import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import HeroBackdrop from './HeroBackdrop'
import { DEFAULT_HERO_PHOTOS } from '../../lib/heroPhotos'

const srcs = (c) => [...c.querySelectorAll('img')].map((i) => i.getAttribute('src'))
const active = (c) => c.querySelector('img.is-active')?.getAttribute('src')

describe('HeroBackdrop', () => {
  afterEach(() => vi.useRealTimers())

  it('shows nothing but the backdrop colour while the home page is loading', () => {
    const { container } = render(<HeroBackdrop photos={null} />)
    expect(container.querySelectorAll('img')).toHaveLength(0)
  })

  it('falls back to the built-in Palawan photos, loading only the first two up front', () => {
    const { container } = render(<HeroBackdrop photos={[]} />)
    expect(srcs(container)).toEqual(DEFAULT_HERO_PHOTOS.slice(0, 2))
  })

  it('cycles through uploaded photos, resized by Cloudinary, keeping shown ones mounted', () => {
    vi.useFakeTimers()
    const photos = ['https://res.cloudinary.com/demo/image/upload/v1/a.jpg', 'https://res.cloudinary.com/demo/image/upload/v1/b.jpg', 'https://res.cloudinary.com/demo/image/upload/v1/c.jpg']
    const { container } = render(<HeroBackdrop photos={photos} />)
    expect(active(container)).toBeUndefined() // fades in a moment after mount
    act(() => vi.advanceTimersByTime(100))
    expect(active(container)).toBe('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1800,c_limit/v1/a.jpg')
    act(() => vi.advanceTimersByTime(7000))
    expect(active(container)).toContain('/b.jpg')
    expect(srcs(container)).toHaveLength(3)
    act(() => vi.advanceTimersByTime(14000))
    expect(active(container)).toContain('/a.jpg') // wrapped round
  })
})
