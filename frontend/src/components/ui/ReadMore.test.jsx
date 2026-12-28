import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ReadMore from './ReadMore'
import MoreList from './MoreList'

/** jsdom has no layout: pretend the text is taller than the lines shown (or not). */
const layout = (scroll, client) => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(scroll)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(client)
}

describe('ReadMore', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(cb) { this.cb = cb }
      observe() { this.cb() }
      disconnect() {}
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('opens and closes long text; the whole text is always in the page', async () => {
    const user = userEvent.setup()
    layout(300, 100)
    render(<ReadMore lines={4} about="El Nido">Long text</ReadMore>)
    const text = screen.getByText('Long text')
    expect(text).toHaveClass('max-sm:line-clamp-4')
    await user.click(screen.getByRole('button', { name: 'Read more about El Nido', expanded: false }))
    expect(text).not.toHaveClass('max-sm:line-clamp-4')
    await user.click(screen.getByRole('button', { name: /Show less/, expanded: true }))
    expect(text).toHaveClass('max-sm:line-clamp-4')
  })

  it('has no button when everything fits', () => {
    layout(100, 100)
    render(<ReadMore>Short</ReadMore>)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('MoreList', () => {
  const list = (n) => <MoreList items={Array.from({ length: n }, (_, i) => `Item ${i + 1}`)} limit={4} noun="stops">{(x) => x}</MoreList>

  it('folds the rest of a long list on phones', async () => {
    const user = userEvent.setup()
    render(list(7))
    expect(screen.getByText('Item 4')).not.toHaveClass('max-sm:hidden')
    expect(screen.getByText('Item 5')).toHaveClass('max-sm:hidden')
    await user.click(screen.getByRole('button', { name: 'Show all 7 stops' }))
    expect(screen.getByText('Item 5')).not.toHaveClass('max-sm:hidden')
  })

  it('does not fold away a single item', () => {
    render(list(5))
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Item 5')).not.toHaveClass('max-sm:hidden')
  })
})
