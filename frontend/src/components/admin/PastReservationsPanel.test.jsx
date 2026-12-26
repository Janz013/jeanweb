import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { mockGet } from '../../test/mockApi'
import { adminUser } from '../../test/fixtures'
import SettingsPage from '../../pages/admin/SettingsPage'
import { addDaysYmd, todayYmd } from '../../lib/dates'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const storage = { data: { totalBytes: 1024, tables: [], cleanable: { notifications: 0, activityLogs: 0 }, rules: { notificationDays: 90, activityLogDays: 730 } } }
const row = (id, extra = {}) => ({ id, referenceNo: `OIP-2611${id}-AAAA`, contactName: `Guest ${id}`, tourTitle: 'El Nido Tour A', travelDate: '2026-11-10', numTravelers: 2, status: 'COMPLETED', paymentStatus: 'PAID', partnerAgency: null, hasReview: false, payments: 0, ...extra })

const open = (past) => {
  mockGet(api, { '/admin/settings': { data: {} }, '/admin/storage': storage, '/admin/past-reservations': past })
  renderAt('/admin/settings?tab=storage', <Route path="/admin/settings" element={<SettingsPage />} />, { auth: fakeAuth(adminUser) })
}

describe('Settings → Storage → Delete past reservations', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists past reservations for the chosen dates, and deletes only the ticked ones after confirming', async () => {
    const seen = []
    let rows = [row(1, { payments: 2 }), row(2, { hasReview: true }), row(3)]
    open((params) => {
      seen.push(params)
      return { data: { items: rows, total: rows.length, limit: 500 } }
    })
    const user = userEvent.setup()

    expect(await screen.findByText('OIP-26111-AAAA')).toBeInTheDocument()
    const yesterday = addDaysYmd(todayYmd(), -1)
    expect(seen[0]).toEqual({ to: yesterday })
    expect(screen.getByLabelText('to')).toHaveAttribute('max', yesterday)
    expect(screen.getByText('Review kept')).toBeInTheDocument()

    const del = screen.getByRole('button', { name: /Delete ticked/ })
    expect(del).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'Tick OIP-26111-AAAA' }))
    await user.click(screen.getByRole('checkbox', { name: 'Tick OIP-26113-AAAA' }))
    expect(screen.getByText('2 ticked')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete ticked (2)' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete 2 reservations?' })
    expect(within(dialog).getByText(/1 of them has recorded payments/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Keep them' }))
    expect(api.post).not.toHaveBeenCalled()

    api.post.mockImplementation(async () => {
      rows = [row(2, { hasReview: true })]
      return { data: { success: true, message: '2 reservations deleted', data: { deleted: 2, trips: 0 } } }
    })
    await user.click(screen.getByRole('button', { name: 'Delete ticked (2)' }))
    await user.click(screen.getByRole('button', { name: /Delete for good/ }))
    expect(api.post).toHaveBeenCalledWith('/admin/past-reservations/delete', { ids: [1, 3] })
    await waitFor(() => expect(screen.queryByText('OIP-26111-AAAA')).not.toBeInTheDocument())
    expect(screen.getByText('OIP-26112-AAAA')).toBeInTheDocument()
    expect(screen.getByText('0 ticked')).toBeInTheDocument()
  })

  it('"Tick all" ticks every listed reservation, and changing the dates loads that range', async () => {
    const seen = []
    open((params) => {
      seen.push(params)
      return { data: { items: [row(1), row(2)], total: 2, limit: 500 } }
    })
    const user = userEvent.setup()
    await screen.findByText('OIP-26111-AAAA')
    await user.click(screen.getByRole('checkbox', { name: 'Tick all' }))
    expect(screen.getByText('2 ticked')).toBeInTheDocument()

    const from = screen.getByLabelText(/Trip date from/)
    await user.type(from, '2026-11-01')
    await waitFor(() => expect(seen.at(-1)).toEqual({ from: '2026-11-01', to: addDaysYmd(todayYmd(), -1) }))
    expect(await screen.findByText('0 ticked')).toBeInTheDocument() // ticks reset for the new range
  })

  it('says so when nothing is in the range', async () => {
    open({ data: { items: [], total: 0, limit: 500 } })
    expect(await screen.findByText('No reservations with a trip date in this range.')).toBeInTheDocument()
  })
})
