import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import ContactPage from './ContactPage'
import { renderAt, Route } from '../../test/renderWithRouter'
import { apiError } from '../../test/mockApi'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const renderContact = () => renderAt('/contact', <Route path="/contact" element={<ContactPage />} />)

async function fill(user, { email = 'maria@example.com' } = {}) {
  await user.type(screen.getByLabelText('Full name'), 'Maria Santos')
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Subject'), 'Group of 12')
  await user.type(screen.getByLabelText('Message'), 'Do you have space on Dec 20?')
}

describe('ContactPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows agency contact details from settings', () => {
    renderContact()
    expect(screen.getByRole('link', { name: 'agency@test.local' })).toHaveAttribute('href', 'mailto:agency@test.local')
    // Phone and hours are not set yet, so they are hidden rather than shown empty.
    expect(screen.queryByText('Phone', { selector: 'p' })).not.toBeInTheDocument()
  })

  it('validates required fields before sending', async () => {
    const user = userEvent.setup()
    renderContact()
    await user.click(screen.getByRole('button', { name: /send message/i }))
    expect(await screen.findByText('Please enter your name')).toBeInTheDocument()
    expect(screen.getByText('Please enter your email')).toBeInTheDocument()
    expect(screen.getByText('Please enter your message')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('rejects an invalid email', async () => {
    const user = userEvent.setup()
    renderContact()
    await fill(user, { email: 'not-an-email' })
    await user.click(screen.getByRole('button', { name: /send message/i }))
    expect(await screen.findByText('Please enter a valid email')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('sends the inquiry (with empty honeypot) and shows the thank-you message', async () => {
    api.post.mockResolvedValue({ data: { success: true, message: 'Thank you! We received your message.' } })
    const user = userEvent.setup()
    renderContact()
    await fill(user)
    await user.click(screen.getByRole('button', { name: /send message/i }))
    expect(await screen.findByText('Thank you! We received your message.')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/inquiries', {
      name: 'Maria Santos',
      email: 'maria@example.com',
      phone: '',
      subject: 'Group of 12',
      message: 'Do you have space on Dec 20?',
      website: '',
    })
  })

  it('shows server-side field errors next to the field', async () => {
    api.post.mockRejectedValue(apiError(422, 'Please check the highlighted fields', [{ field: 'email', message: 'Email domain not allowed' }]))
    const user = userEvent.setup()
    renderContact()
    await fill(user)
    await user.click(screen.getByRole('button', { name: /send message/i }))
    expect(await screen.findByText('Email domain not allowed')).toBeInTheDocument()
  })

  it('explains rate limiting', async () => {
    api.post.mockRejectedValue(apiError(429, 'Too many requests'))
    const user = userEvent.setup()
    renderContact()
    await fill(user)
    await user.click(screen.getByRole('button', { name: /send message/i }))
    expect(await screen.findByText('Too many messages. Please try again later.')).toBeInTheDocument()
  })
})
