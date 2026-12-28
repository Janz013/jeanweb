import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Reveal from './Reveal'

describe('Reveal', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows its content straight away when the browser cannot tell what is on screen', () => {
    render(<Reveal>Hello</Reveal>)
    expect(screen.getByText('Hello')).toHaveClass('is-in')
  })

  it('waits until it is scrolled into view, then stays', () => {
    let notify
    const disconnect = vi.fn()
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb) { notify = cb }
      observe() {}
      disconnect = disconnect
    })
    render(<Reveal>Hello</Reveal>)
    expect(screen.getByText('Hello')).not.toHaveClass('is-in')
    act(() => notify([{ isIntersecting: true }]))
    expect(screen.getByText('Hello')).toHaveClass('is-in')
    expect(disconnect).toHaveBeenCalled()
  })
})
