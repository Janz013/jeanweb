import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import DepartureCalendar from './DepartureCalendar'
import { addDaysYmd, todayYmd } from '../../lib/dates'

const day = (n) => addDaysYmd(todayYmd(), n)
// A daily tour: every day for 70 days except day 5 (closed), and two pick-up times on day 2.
const schedules = [
  ...Array.from({ length: 70 }, (_, i) => i + 1)
    .filter((n) => n !== 5)
    .map((n) => ({ id: n, departureDate: day(n), departureTime: '07:00', price: '2500.00' })),
  { id: 1000, departureDate: day(2), departureTime: '13:00', price: '2500.00' },
].sort((a, b) => a.departureDate.localeCompare(b.departureDate) || a.departureTime.localeCompare(b.departureTime))

function Harness({ onPick = () => {} }) {
  const [id, setId] = useState(null)
  return (
    <DepartureCalendar
      schedules={schedules}
      selectedId={id}
      onSelect={(v) => {
        setId(v)
        onPick(v)
      }}
    />
  )
}

const longDate = (ymd) => new Date(`${ymd}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

describe('DepartureCalendar', () => {
  it('only open days can be picked, and a day with two pick-up times offers both', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)
    // A closed day is not a choice.
    expect(screen.queryByRole('radio', { name: new RegExp(longDate(day(5))) })).not.toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: new RegExp(longDate(day(2))) }))
    expect(onPick).toHaveBeenLastCalledWith(2)
    await user.click(screen.getByRole('button', { name: '1:00 PM' }))
    expect(onPick).toHaveBeenLastCalledWith(1000)
    expect(screen.getByRole('radio', { name: new RegExp(longDate(day(2))) })).toHaveAttribute('aria-checked', 'true')
  })

  it('moves between the months that have dates, and no further', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled()
    const next = screen.getByRole('button', { name: 'Next month' })
    while (!next.disabled) await user.click(next)
    expect(screen.getByRole('radio', { name: new RegExp(longDate(day(70))) })).toBeInTheDocument()
  })
})
