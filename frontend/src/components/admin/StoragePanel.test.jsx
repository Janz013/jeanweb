import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { mockGet } from '../../test/mockApi'
import { adminUser } from '../../test/fixtures'
import SettingsPage from '../../pages/admin/SettingsPage'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const usage = (cleanable = { notifications: 12, activityLogs: 3 }) => ({
  data: {
    totalBytes: 3 * 1024 * 1024,
    tables: [
      { table: 'bookings', label: 'Reservations', rows: 1200, bytes: 2 * 1024 * 1024 },
      { table: 'notifications', label: 'Staff notifications', rows: 40, bytes: 512 * 1024 },
    ],
    cleanable,
    rules: { notificationDays: 90, activityLogDays: 730 },
  },
})

describe('Settings → Storage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the database size and cleans up old notifications and logs', async () => {
    let calls = 0
    mockGet(api, { '/admin/settings': { data: {} }, '/admin/storage': () => (calls++ === 0 ? usage() : usage({ notifications: 0, activityLogs: 0 })) })
    api.post.mockResolvedValue({ data: { success: true, data: { removed: { notifications: 12, activityLogs: 3 }, freedBytes: 400 * 1024 } } })
    renderAt('/admin/settings?tab=storage', <Route path="/admin/settings" element={<SettingsPage />} />, { auth: fakeAuth(adminUser) })

    expect(await screen.findByTestId('storage-total')).toHaveTextContent('3 MB')
    expect(screen.getByText('Reservations')).toBeInTheDocument()
    expect(screen.getByText(/2 MB · 1,200 rows/)).toBeInTheDocument()
    expect(screen.getByText(/older than 90 days/)).toHaveTextContent('12')

    await userEvent.setup().click(screen.getByRole('button', { name: 'Clean up now' }))
    expect(api.post).toHaveBeenCalledWith('/admin/storage/clean-up')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Nothing to clean' })).toBeDisabled())
  })
})
