import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import ProfilePage from './ProfilePage'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { apiError } from '../../test/mockApi'
import { staffUser } from '../../test/fixtures'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

function setup() {
  const auth = fakeAuth(staffUser)
  const user = userEvent.setup()
  renderAt('/admin/profile', <Route path="/admin/profile" element={<ProfilePage />} />, { auth })
  return { user, auth }
}

describe('ProfilePage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('pre-fills details; email is read-only; save is disabled until something changes', () => {
    setup()
    expect(screen.getByLabelText('First name')).toHaveValue('Ana')
    expect(screen.getByLabelText('Email')).toBeDisabled()
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
  })

  it('updates the profile and the logged-in user', async () => {
    const updated = { ...staffUser, phone: null }
    api.patch.mockResolvedValue({ data: { success: true, data: updated, message: 'Profile updated' } })
    const { user, auth } = setup()
    await user.clear(screen.getByLabelText(/mobile number/i))
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    expect(await screen.findByText('Profile updated')).toBeInTheDocument()
    // An emptied phone is sent as null so the API clears it.
    expect(api.patch).toHaveBeenCalledWith('/auth/me', { firstName: 'Ana', lastName: 'Reyes', phone: null })
    expect(auth.setUser).toHaveBeenCalledWith(updated)
  })

  it('shows a wrong current password on that field', async () => {
    api.patch.mockRejectedValue(apiError(400, 'Your current password is incorrect'))
    const { user } = setup()
    await user.type(screen.getByLabelText('Current password'), 'Wrong1234')
    await user.type(screen.getByLabelText('New password'), 'Better2026')
    await user.type(screen.getByLabelText('Confirm new password'), 'Better2026')
    await user.click(screen.getByRole('button', { name: 'Update password' }))
    expect(await screen.findByText('Your current password is incorrect')).toBeInTheDocument()
  })

  it('changes the password', async () => {
    api.patch.mockResolvedValue({ data: { success: true, data: null } })
    const { user } = setup()
    await user.type(screen.getByLabelText('Current password'), 'Old12345')
    await user.type(screen.getByLabelText('New password'), 'Better2026')
    await user.type(screen.getByLabelText('Confirm new password'), 'Better2026')
    await user.click(screen.getByRole('button', { name: 'Update password' }))
    expect(await screen.findByText(/Password changed/)).toBeInTheDocument()
    expect(api.patch).toHaveBeenCalledWith('/auth/me/password', { currentPassword: 'Old12345', newPassword: 'Better2026' })
    expect(screen.getByLabelText('Current password')).toHaveValue('')
  })

  it('refuses reusing the current password', async () => {
    const { user } = setup()
    await user.type(screen.getByLabelText('Current password'), 'Same123456')
    await user.type(screen.getByLabelText('New password'), 'Same123456')
    await user.type(screen.getByLabelText('Confirm new password'), 'Same123456')
    await user.click(screen.getByRole('button', { name: 'Update password' }))
    expect(await screen.findByText(/different from your current one/)).toBeInTheDocument()
    expect(api.patch).not.toHaveBeenCalled()
  })
})
