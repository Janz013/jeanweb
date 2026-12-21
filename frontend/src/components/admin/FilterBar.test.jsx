import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import FilterBar from './FilterBar'

describe('FilterBar', () => {
  it('keeps extra filters behind "More filters" and clears them all', async () => {
    const user = userEvent.setup()
    const onClear = vi.fn()
    render(
      <FilterBar search={<input aria-label="Search" />} more={<label>Tour <select /></label>} activeCount={2} moreActive={1} onClear={onClear}>
        <label>Status <select /></label>
      </FilterBar>,
    )
    // One extra filter is on, so the extra filters start open.
    const toggle = screen.getByRole('button', { name: /Fewer filters/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.click(toggle)
    expect(screen.getByRole('button', { name: /More filters/ })).toHaveTextContent('1') // how many extra filters are on
    await user.click(screen.getByRole('button', { name: /Clear/ }))
    expect(onClear).toHaveBeenCalled()
  })

  it('starts closed when no extra filter is on', () => {
    render(
      <FilterBar search={<input aria-label="Search" />} more={<span>extra</span>}>
        <span>main</span>
      </FilterBar>,
    )
    expect(screen.getByRole('button', { name: /More filters/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: /Clear/ })).not.toBeInTheDocument()
  })
})
