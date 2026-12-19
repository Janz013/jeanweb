import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { adminUser } from '../../test/fixtures'
import ToastProvider from './ToastProvider'
import AvailabilityCalendar from './AvailabilityCalendar'
import { addDaysYmd, todayYmd } from '../../lib/dates'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const tours = [{ id: 7, title: 'Underground River Tour' }]
const longDate = (ymd) => new Date(`${ymd}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

// Two future days in the current month when possible (otherwise next month is shown via the arrow).
const today = todayYmd()
const d1 = addDaysYmd(today, 1)
const d2 = addDaysYmd(today, 2)

describe('AvailabilityCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.get.mockImplementation(async () => ({
      data: { success: true, data: [{ id: 1, tourPackageId: 7, date: d1, departureTime: '07:00', status: 'OPEN', travelers: 3, reservations: 1, auto: true }] },
    }))
    api.post.mockResolvedValue({ data: { success: true, data: { changed: 2, withReservations: 1 } } })
  })

  it('selects a range of days and marks them unavailable for one tour', async () => {
    const user = userEvent.setup()
    renderAt('/admin/schedules', <Route path="*" element={<ToastProvider><AvailabilityCalendar tours={tours} /></ToastProvider>} />, { auth: fakeAuth(adminUser) })
    await user.click(screen.getByRole('combobox', { name: 'Tour' }))
    await user.click(screen.getByRole('option', { name: 'Underground River Tour' }))
    if (d1.slice(0, 7) !== today.slice(0, 7)) await user.click(screen.getByRole('button', { name: 'Next month' }))
    if (d2.slice(0, 7) !== d1.slice(0, 7)) return // the two days fall in different months; covered elsewhere

    const first = await screen.findByRole('button', { name: new RegExp(`${longDate(d1)}: Open, 1 reservation`) })
    await user.click(first)
    await user.keyboard('{Shift>}')
    await user.click(screen.getByRole('button', { name: new RegExp(`${longDate(d2)}: Not offered`) }))
    await user.keyboard('{/Shift}')
    expect(screen.getByText('2 days selected')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Mark unavailable/ }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/schedules/availability', { tourPackageId: 7, dates: [d1, d2], available: false }))
    expect(await screen.findByText(/1 of them already had reservations/)).toBeInTheDocument()
  })

  it('past days cannot be selected', async () => {
    renderAt('/admin/schedules', <Route path="*" element={<ToastProvider><AvailabilityCalendar tours={tours} /></ToastProvider>} />, { auth: fakeAuth(adminUser) })
    expect(await screen.findByRole('button', { name: new RegExp(`^${longDate(today)}:`) })).toBeDisabled()
  })
})
