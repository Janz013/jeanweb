import { describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor } from '@testing-library/react'
import api from '../../lib/api'
import { RequireAuth } from './RouteGuards'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { apiError } from '../../test/mockApi'
import { adminUser, staffUser } from '../../test/fixtures'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const routes = (
  <>
    <Route path="/admin" element={<RequireAuth roles={['ADMIN', 'STAFF']}><p>Admin area</p></RequireAuth>} />
    <Route path="/admin/settings" element={<RequireAuth roles={['ADMIN']}><p>Settings</p></RequireAuth>} />
    <Route path="/admin/login" element={<p>Login page</p>} />
    <Route path="/" element={<p>Home page</p>} />
  </>
)
const loc = () => screen.getByTestId('location').textContent

describe('RequireAuth', () => {
  it('waits while the session is being checked', () => {
    renderAt('/admin', routes, { auth: { ...fakeAuth(), status: 'loading' } })
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session')
  })

  it('sends visitors to the staff login and remembers where they were going', () => {
    renderAt('/admin?tab=x', routes)
    expect(screen.getByText('Login page')).toBeInTheDocument()
    expect(loc()).toBe('/admin/login?next=%2Fadmin%3Ftab%3Dx')
  })

  it('lets staff into the admin area', () => {
    renderAt('/admin', routes, { auth: fakeAuth(staffUser) })
    expect(screen.getByText('Admin area')).toBeInTheDocument()
  })

  it('keeps staff out of admin-only pages (back to their dashboard)', () => {
    renderAt('/admin/settings', routes, { auth: fakeAuth(staffUser) })
    expect(screen.getByText('Admin area')).toBeInTheDocument()
    expect(screen.queryByText('Settings')).not.toBeInTheDocument()
  })

  it('admins can open admin-only pages', () => {
    renderAt('/admin/settings', routes, { auth: fakeAuth(adminUser) })
    expect(screen.getByText('Settings')).toBeInTheDocument()
  })

  it('logs the user out of the UI when any API call returns 401 (expired session)', async () => {
    api.get.mockImplementation(async (path) => (path === '/auth/me' ? { data: { success: true, data: staffUser } } : Promise.reject(apiError(404, 'x'))))
    renderAt('/admin', routes, { realAuth: true })
    expect(await screen.findByText('Admin area')).toBeInTheDocument()
    act(() => window.dispatchEvent(new CustomEvent('auth:unauthorized')))
    await waitFor(() => expect(screen.getByText('Login page')).toBeInTheDocument())
  })
})
