import { screen } from '@testing-library/react'
import { renderAt, Route } from '../../test/renderWithRouter'
import { settings } from '../../test/fixtures'
import LegalPage from './LegalPage'

const routes = (
  <>
    <Route path="/privacy" element={<LegalPage kind="privacy" />} />
    <Route path="/terms" element={<LegalPage kind="terms" />} />
  </>
)

describe('LegalPage', () => {
  it('shows the built-in Privacy Policy draft until the admin writes one', () => {
    renderAt('/privacy', routes)
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Your rights' })).toBeInTheDocument()
    expect(screen.getByText(/National Privacy Commission/)).toBeInTheDocument()
  })

  it('shows the text saved in Settings, with its last-updated date', () => {
    renderAt('/terms', routes, { settings: { ...settings, legal: { terms: '## Bookings\n- Be on time\n- Bring an ID', termsUpdatedOn: '2026-12-20' } } })
    expect(screen.getByRole('heading', { level: 2, name: 'Bookings' })).toBeInTheDocument()
    expect(screen.getByText('Bring an ID')).toBeInTheDocument()
    expect(screen.getByText('Last updated December 20, 2026')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Your responsibilities' })).not.toBeInTheDocument()
  })
})
