import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SeaDecor from './SeaDecor'

describe('SeaDecor', () => {
  it.each(['hero', 'tours', 'destinations', 'why', 'steps', 'reviews', 'panel', 'banner0', 'banner1', 'banner2', 'seabed', 'margins'])('draws the %s scene as decoration only', (scene) => {
    const { container } = render(<SeaDecor scene={scene} />)
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
    expect(container.firstChild).toHaveClass('pointer-events-none')
    expect(container.querySelectorAll('svg').length).toBeGreaterThan(1)
    expect(container.innerHTML).not.toMatch(/NaN|undefined/)
  })
})
