import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import Select from './Select'
import DateInput from './DateInput'

function Controlled() {
  const [v, setV] = useState('b')
  return (
    <>
      <label>
        Fruit
        <Select value={v} onChange={(e) => setV(e.target.value)}>
          <option value="a">Apple</option>
          <option value="b">Banana</option>
          <option value="c" disabled>
            Cherry
          </option>
          <option value="d">Durian</option>
        </Select>
      </label>
      <output>value:{v}</output>
    </>
  )
}

describe('Select', () => {
  it('shows the chosen option and picks from the list with the mouse', async () => {
    const user = userEvent.setup()
    render(<Controlled />)
    const box = screen.getByRole('combobox', { name: 'Fruit' })
    expect(box).toHaveTextContent('Banana')
    await user.click(box)
    const list = screen.getByRole('listbox')
    expect(within(list).getByRole('option', { name: 'Banana' })).toHaveAttribute('aria-selected', 'true')
    await user.click(within(list).getByRole('option', { name: 'Apple' }))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByText('value:a')).toBeInTheDocument()
    expect(box).toHaveTextContent('Apple')
    expect(box).toHaveFocus()
  })

  it('works from the keyboard and skips disabled options', async () => {
    const user = userEvent.setup()
    render(<Controlled />)
    screen.getByRole('combobox', { name: 'Fruit' }).focus()
    await user.keyboard('{ArrowDown}')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(screen.getByText('value:d')).toBeInTheDocument()
    await user.keyboard('{ArrowDown}{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByText('value:d')).toBeInTheDocument()
  })

  it('works with react-hook-form register() and reset()', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    function F() {
      const { register, handleSubmit, reset } = useForm({ defaultValues: { method: 'CASH' } })
      return (
        <form onSubmit={handleSubmit(onSave)}>
          <label htmlFor="m">Method</label>
          <Select id="m" {...register('method')}>
            <option value="CASH">Cash</option>
            <option value="GCASH">GCash</option>
          </Select>
          <button type="button" onClick={() => reset({ method: 'CASH' })}>
            Reset
          </button>
          <button>Save</button>
        </form>
      )
    }
    render(<F />)
    const box = screen.getByRole('combobox', { name: 'Method' })
    expect(box).toHaveTextContent('Cash')
    await user.click(box)
    await user.click(screen.getByRole('option', { name: 'GCash' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSave.mock.calls[0][0]).toEqual({ method: 'GCASH' })
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(box).toHaveTextContent('Cash')
  })
})

describe('DateInput', () => {
  function D({ min, max }) {
    const [v, setV] = useState('2026-12-19')
    return (
      <>
        <label>
          Travel date
          <DateInput min={min} max={max} value={v} onChange={(e) => setV(e.target.value)} />
        </label>
        <output>value:{v}</output>
      </>
    )
  }

  it('shows a readable date and picks a day from the calendar', async () => {
    const user = userEvent.setup()
    render(<D />)
    const btn = screen.getByRole('button', { name: /Travel date: Dec 19, 2026/ })
    await user.click(btn)
    const cal = screen.getByRole('dialog', { name: 'Choose a date' })
    expect(within(cal).getByText('December 2026')).toBeInTheDocument()
    expect(within(cal).getByRole('button', { name: 'Saturday, December 19, 2026' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(cal).getByRole('button', { name: 'Thursday, December 24, 2026' }))
    expect(screen.getByText('value:2026-12-24')).toBeInTheDocument()
    expect(btn).toHaveTextContent('Dec 24, 2026')
  })

  it('moves by keyboard and month, honours min/max, and clears', async () => {
    const user = userEvent.setup()
    render(<D min="2026-12-10" max="2027-01-31" />)
    await user.click(screen.getByRole('button', { name: /Travel date/ }))
    const cal = screen.getByRole('dialog')
    expect(within(cal).getByRole('button', { name: 'Wednesday, December 9, 2026' })).toBeDisabled()
    expect(within(cal).getByRole('button', { name: 'Previous month' })).toBeDisabled()
    await user.keyboard('{ArrowRight}{ArrowDown}')
    await user.keyboard('{Enter}')
    expect(screen.getByText('value:2026-12-27')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Travel date/ }))
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByText('January 2027')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByText('value:')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Travel date: not set/ })).toHaveTextContent('Pick a date')
  })
})
