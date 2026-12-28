import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Navbar from './Navbar'
import { renderAt, Route } from '../../test/renderWithRouter'

describe('Navbar', () => {
  it('opens and closes the mobile menu, and closes it after navigating', async () => {
    const user = userEvent.setup()
    renderAt('/', <Route path="*" element={<Navbar />} />)
    expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const mobile = screen.getByRole('navigation', { name: 'Mobile' })
    expect(mobile).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const links = screen.getByRole('navigation', { name: 'Mobile' }).querySelectorAll('a')
    await user.click([...links].find((a) => a.textContent === 'Gallery'))
    expect(screen.getByTestId('location')).toHaveTextContent('/gallery')
    expect(screen.queryByRole('navigation', { name: 'Mobile' })).not.toBeInTheDocument()
  })

  it('marks the current page', () => {
    renderAt('/tours', <Route path="*" element={<Navbar />} />)
    const main = screen.getByRole('navigation', { name: 'Main' })
    expect(main.querySelector('[aria-current="page"]')).toHaveTextContent('Tour Packages')
  })
})

describe('Navbar and accounts', () => {
  it('travelers see no Log in or sign-up, only booking actions', () => {
    renderAt('/', <Route path="*" element={<Navbar />} />)
    expect(screen.queryByRole('link', { name: /log in/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /create an account|sign up|register/i })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Track booking' })).toHaveAttribute('href', '/bookings/track')
    expect(screen.getByRole('link', { name: 'Book a tour' })).toBeInTheDocument()
  })

  it('a logged-in staff member gets a small menu with the dashboard and log out', async () => {
    const { fakeAuth } = await import('../../test/renderWithRouter')
    const { staffUser } = await import('../../test/fixtures')
    const auth = fakeAuth(staffUser)
    const user = userEvent.setup()
    renderAt('/', <Route path="*" element={<Navbar />} />, { auth })
    await user.click(screen.getByRole('button', { name: /ana/i }))
    const menu = screen.getByRole('menu', { name: 'Account' })
    expect(menu).toHaveTextContent('Admin dashboard')
    expect(menu).toHaveTextContent('Profile & security')
    await user.click(screen.getByRole('menuitem', { name: /log out/i }))
    expect(auth.logout).toHaveBeenCalled()
  })
})

describe('Navbar bar and logo', () => {
  it('is solid white with the dark logo on every page', () => {
    const { container } = renderAt('/', <Route path="*" element={<Navbar />} />)
    expect(container.querySelector('header').className).toContain('bg-white/95')
    expect(screen.getByRole('img', { name: 'Travel and Tours' })).toHaveAttribute('src', '/brand/logo-wide-clear.png')
  })
})
