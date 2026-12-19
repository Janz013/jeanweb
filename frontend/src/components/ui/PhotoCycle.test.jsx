import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import PhotoCycle from './PhotoCycle'

const active = (c) => c.querySelector('img.is-active')?.getAttribute('src')

describe('PhotoCycle', () => {
  afterEach(() => vi.useRealTimers())

  it('shows a plain photo when there is only one', () => {
    const { container } = render(<PhotoCycle photos={['/a.jpg', null]} />)
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(container.querySelector('img.hero-slide')).toBeNull()
  })

  it('cycles through the photos after its own delay, and wraps round', () => {
    vi.useFakeTimers()
    const { container } = render(<PhotoCycle photos={['/a.jpg', '/b.jpg', '/c.jpg']} interval={5000} offset={2000} />)
    act(() => vi.advanceTimersByTime(100))
    expect(active(container)).toBe('/a.jpg')
    act(() => vi.advanceTimersByTime(5000)) // still waiting for its 2 s delay plus one interval
    expect(active(container)).toBe('/a.jpg')
    act(() => vi.advanceTimersByTime(2000))
    expect(active(container)).toBe('/b.jpg')
    act(() => vi.advanceTimersByTime(10000))
    expect(active(container)).toBe('/a.jpg')
    expect(container.querySelectorAll('img')).toHaveLength(3)
  })
})
