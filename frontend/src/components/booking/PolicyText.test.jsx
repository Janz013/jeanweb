import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import PolicyText from './PolicyText'

describe('PolicyText', () => {
  it('keeps the summary lines, uses plain lines as headings among bullets, and shows the notes', () => {
    const policy = {
      summary: '• Confirmed bookings are non-refundable.\n• No-shows forfeit the payment.',
      refundableCases: ['Weather advisories', '• Free rebooking if the Coast Guard stops trips.', '• Full refund if you cannot rebook.', 'No-shows', '• No refund.'],
      notes: 'Refunds are reviewed by our staff.',
    }
    const { container } = render(<PolicyText policy={policy} />)
    const lists = container.querySelectorAll('ul')
    expect(lists).toHaveLength(3)
    expect(within(lists[0]).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Confirmed bookings are non-refundable.', 'No-shows forfeit the payment.'])
    expect(within(lists[1]).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('Weather advisories').tagName).toBe('P')
    expect(screen.getByText('No-shows').tagName).toBe('P')
    expect(container.textContent).not.toContain('•')
    expect(screen.getByText('Refunds are reviewed by our staff.')).toBeInTheDocument()
  })

  it('lists every case when none start with a bullet', () => {
    const { container } = render(<PolicyText policy={{ summary: 'Non-refundable.', refundableCases: ['Bad weather', 'Tour cancelled by us'] }} />)
    expect(within(container.querySelector('ul')).getAllByRole('listitem')).toHaveLength(2)
  })
})
