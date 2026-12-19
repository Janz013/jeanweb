import { describe, expect, it } from 'vitest'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Navbar from './Navbar'
import { fakeAuth, renderAt, Route } from '../../test/renderWithRouter'
import { adminUser } from '../../test/fixtures'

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

describe('Navbar branding', () => {
  it('shows the placeholder mark and name until the agency sets its own', () => {
    renderAt('/', <Route path="*" element={<Navbar />} />, { settings: {} })
    expect(screen.getByRole('link', { name: 'Your Travel Agency home' })).toHaveTextContent('Your Travel Agency')
  })

  it("shows the agency's short name, then its uploaded logo", () => {
    const company = { name: 'Sunrise Palawan Travel and Tours', shortName: 'Sunrise Palawan' }
    const { unmount } = renderAt('/', <Route path="*" element={<Navbar />} />, { settings: { company } })
    expect(screen.getByRole('link', { name: 'Sunrise Palawan Travel and Tours home' })).toHaveTextContent('Sunrise Palawan')
    unmount()
    renderAt('/', <Route path="*" element={<Navbar />} />, { settings: { company, branding: { logoUrl: 'https://res.cloudinary.com/demo/logo.png' } } })
    expect(screen.getByRole('img', { name: 'Sunrise Palawan Travel and Tours' })).toHaveAttribute('src', 'https://res.cloudinary.com/demo/logo.png')
  })
})

describe('Navbar over a photo banner', () => {
  it('is see-through with white lettering at the top, and solid white once scrolled', async () => {
    const { container } = renderAt('/', <Route path="*" element={<Navbar photoTop />} />, { settings: {} })
    const header = container.querySelector('header')
    const name = () => screen.getByRole('link', { name: 'Your Travel Agency home' }).querySelector('span')
    expect(header.className).toContain('to-transparent')
    expect(name().className).toContain('text-white')

    window.scrollY = 200
    await act(async () => window.dispatchEvent(new Event('scroll')))
    expect(header.className).toContain('bg-white/95')
    expect(name().className).toContain('text-brand-800')
    window.scrollY = 0
  })

  it('stays solid white on pages without a photo banner', () => {
    const { container } = renderAt('/bookings/track', <Route path="*" element={<Navbar />} />)
    expect(container.querySelector('header').className).toContain('bg-white/95')
  })
})

describe('Staff account button on the see-through bar', () => {
  it('is white over the photo and navy on the white bar', () => {
    const { unmount } = renderAt('/', <Route path="*" element={<Navbar photoTop />} />, { auth: fakeAuth(adminUser) })
    expect(screen.getByRole('button', { name: /Site/ }).className).toContain('text-white')
    unmount()
    renderAt('/bookings/track', <Route path="*" element={<Navbar />} />, { auth: fakeAuth(adminUser) })
    expect(screen.getByRole('button', { name: /Site/ }).className).toContain('text-brand-700')
  })
})
