import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import HeroSea from './HeroSea'

describe('HeroSea', () => {
  it('is decoration only: hidden from screen readers and never in the way of a click', () => {
    const { container } = render(<HeroSea />)
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
    expect(container.firstChild).toHaveClass('pointer-events-none')
  })

  it('draws waves that end at the height they start, so the loop has no jump', () => {
    const { container } = render(<HeroSea />)
    const paths = [...container.querySelectorAll('.hero-wave path')].map((p) => p.getAttribute('d'))
    expect(paths).toHaveLength(4)
    for (const d of paths) {
      const start = d.match(/^M0 (\d+)/)[1]
      expect(d).toContain(` 1440 ${start}C`)
      expect(d).toContain(` 2880 ${start}V`)
    }
  })
})
