import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import LoginPage from './LoginPage'
import ForgotPasswordPage from './ForgotPasswordPage'
import ResetPasswordPage from './ResetPasswordPage'
import { GuestOnly } from '../../components/auth/RouteGuards'
import { renderAt, Route } from '../../test/renderWithRouter'
import { apiError } from '../../test/mockApi'
import { adminUser, staffUser } from '../../test/fixtures'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const ok = (data, message) => ({ data: { success: true, data, message } })
const loc = () => screen.getByTestId('location').textContent

/** Real AuthProvider; /auth/me says "not logged in" unless told otherwise. */
function setup(url, routes) {
  api.get.mockImplementation(async (path) => {
    if (path === '/auth/me') throw apiError(401, 'Please log in')
    throw apiError(404, 'not mocked')
  })
  const user = userEvent.setup()
  renderAt(
    url,
    <>
      <Route element={<GuestOnly />}>
        <Route path="/admin/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/admin" element={<p>Admin dashboard</p>} />
      <Route path="*" element={<p>Somewhere else</p>} />
      {routes}
    </>,
    { realAuth: true },
  )
  return user
}

beforeEach(() => vi.clearAllMocks())

describe('Staff login', () => {
  it('is clearly for staff and points travelers to booking tracking instead', async () => {
    setup('/admin/login')
    expect(await screen.findByRole('heading', { name: 'Staff login' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /create an account/i })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /track your reservation/i })[0]).toHaveAttribute('href', '/bookings/track')
  })

  it('validates before calling the API', async () => {
    const user = setup('/admin/login')
    await user.click(await screen.findByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Please enter your email')).toBeInTheDocument()
    expect(screen.getByText('Please enter your password')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('logs in with remember-me and returns to the page in ?next=', async () => {
    api.post.mockResolvedValue(ok(staffUser))
    const user = setup('/admin/login?next=%2Fadmin%2Freservations%3Fstatus%3DPENDING')
    await user.type(await screen.findByLabelText('Email'), 'ana@agency.test')
    await user.type(screen.getByLabelText('Password'), 'Secret123')
    await user.click(screen.getByLabelText('Keep me logged in'))
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(loc()).toBe('/admin/reservations?status=PENDING'))
    expect(api.post).toHaveBeenCalledWith('/auth/login', { email: 'ana@agency.test', password: 'Secret123', rememberMe: true })
  })

  it('ignores an off-site ?next= and goes to the admin dashboard', async () => {
    api.post.mockResolvedValue(ok(adminUser))
    const user = setup('/admin/login?next=%2F%2Fevil.com')
    await user.type(await screen.findByLabelText('Email'), 'ana@agency.test')
    await user.type(screen.getByLabelText('Password'), 'Secret123')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(loc()).toBe('/admin'))
  })

  it('shows wrong-password and suspended-account messages from the API', async () => {
    api.post.mockRejectedValueOnce(apiError(401, 'Incorrect email or password'))
    const user = setup('/admin/login')
    await user.type(await screen.findByLabelText('Email'), 'ana@agency.test')
    await user.type(screen.getByLabelText('Password'), 'wrong1234')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Incorrect email or password')).toBeInTheDocument()

    api.post.mockRejectedValueOnce(apiError(403, 'This account is not active. Please contact us for help.'))
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('This account is not active. Please contact us for help.')).toBeInTheDocument()
  })

  it('explains rate limiting and network errors', async () => {
    api.post.mockRejectedValueOnce(apiError(429, 'Too many requests'))
    const user = setup('/admin/login')
    await user.type(await screen.findByLabelText('Email'), 'ana@agency.test')
    await user.type(screen.getByLabelText('Password'), 'x')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText(/Too many attempts/)).toBeInTheDocument()

    api.post.mockRejectedValueOnce(apiError(undefined, 'Network Error'))
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText(/Could not reach the server/)).toBeInTheDocument()
  })

  it('password field can be shown and hidden', async () => {
    const user = setup('/admin/login')
    const input = await screen.findByLabelText('Password')
    expect(input).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(input).toHaveAttribute('type', 'text')
  })

})

describe('Forgot and reset password', () => {
  it('always shows the same neutral confirmation', async () => {
    api.post.mockResolvedValue(ok(null, 'If an account exists for that email, we sent a link to reset the password.'))
    const user = setup('/forgot-password')
    await user.type(await screen.findByLabelText('Email'), 'someone@example.com')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByText(/If an account exists/)).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/auth/forgot-password', { email: 'someone@example.com' })
  })

  it('rejects a missing token without calling the API', async () => {
    setup('/reset-password')
    expect(await screen.findByText('Reset link not valid')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password')
  })

  it('saves the new password with the token from the link', async () => {
    api.post.mockResolvedValue(ok(null, 'Password updated. Please log in with your new password.'))
    const token = 'a'.repeat(43)
    const user = setup(`/reset-password?token=${token}`)
    await user.type(await screen.findByLabelText('New password'), 'NewPass2026')
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPass2026')
    await user.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(await screen.findByText('Password updated. Please log in with your new password.')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/auth/reset-password', { token, password: 'NewPass2026' })
  })

  it('offers a new link when the token has expired', async () => {
    api.post.mockRejectedValue(apiError(400, 'This reset link is invalid or has expired. Please request a new one.'))
    const user = setup(`/reset-password?token=${'b'.repeat(43)}`)
    await user.type(await screen.findByLabelText('New password'), 'NewPass2026')
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPass2026')
    await user.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(await screen.findByText(/invalid or has expired/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Request a new link' })).toBeInTheDocument()
  })
})

describe('Already logged in', () => {
  it('skips the login page', async () => {
    api.get.mockImplementation(async (path) => (path === '/auth/me' ? ok(staffUser) : Promise.reject(apiError(404, 'x'))))
    renderAt('/admin/login', <><Route element={<GuestOnly />}><Route path="/admin/login" element={<LoginPage />} /></Route><Route path="/admin" element={<p>Admin home</p>} /></>, { realAuth: true })
    expect(await screen.findByText('Admin home')).toBeInTheDocument()
  })
})

describe('Old links', () => {
  it('/login forwards to the staff login and keeps ?next=', async () => {
    const { default: App } = await import('../../App')
    api.get.mockImplementation(async (path) => {
      if (path === '/auth/me') throw apiError(401, 'Please log in')
      return { data: { success: true, data: [] } }
    })
    renderAt('/login?next=%2Fadmin%2Fpayments', <Route path="*" element={<App />} />, { realAuth: true })
    await waitFor(() => expect(loc()).toBe('/admin/login?next=%2Fadmin%2Fpayments'))
  })

  it('the old sign-up and account pages no longer exist', async () => {
    const { default: App } = await import('../../App')
    api.get.mockImplementation(async (path) => {
      if (path === '/auth/me') throw apiError(401, 'Please log in')
      return { data: { success: true, data: [] } }
    })
    renderAt('/register', <Route path="*" element={<App />} />, { realAuth: true })
    expect(await screen.findByText("We couldn't find that page")).toBeInTheDocument()
  })
})
