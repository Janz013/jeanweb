import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import api from '../../lib/api'
import ChatButton from './ChatButton'
import { renderAt, Route } from '../../test/renderWithRouter'

vi.mock('../../lib/api', async () => (await import('../../test/mockApi')).createApiMock())

const at = (path, settings) => renderAt(path, <Route path="*" element={<ChatButton />} />, settings && { settings })

describe('ChatButton', () => {
  beforeEach(() => vi.clearAllMocks())

  it('opens "Send us a message" in a pop-up and sends it', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ data: { success: true, message: 'Thank you! We received your message.' } })
    at('/tours')
    await user.click(screen.getByRole('button', { name: 'Chat with us' }))
    await user.click(screen.getByRole('button', { name: 'Send us a message' }))
    const dialog = screen.getByRole('dialog', { name: 'Send us a message' })
    await user.type(within(dialog).getByLabelText('Full name'), 'Maria Santos')
    await user.type(within(dialog).getByLabelText('Email'), 'maria@example.com')
    await user.type(within(dialog).getByLabelText('Subject'), 'Van to El Nido')
    await user.type(within(dialog).getByLabelText('Message'), 'Is there a van at 6 AM?')
    await user.click(within(dialog).getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/inquiries', expect.objectContaining({ name: 'Maria Santos', subject: 'Van to El Nido' })))
    expect(await within(dialog).findByText('Thank you! We received your message.')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('is not offered on the Contact page, which already has the form', async () => {
    const user = userEvent.setup()
    at('/contact', { social: { whatsapp: '09171234567' } })
    await user.click(screen.getByRole('button', { name: 'Chat with us' }))
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send us a message' })).not.toBeInTheDocument()
  })
})
