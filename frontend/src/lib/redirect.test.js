import { describe, expect, it } from 'vitest'
import { homeFor, loginUrl, safeNext } from './redirect'

describe('safeNext', () => {
  it('allows paths on this site', () => {
    expect(safeNext('/admin/reservations?status=PENDING')).toBe('/admin/reservations?status=PENDING')
    expect(safeNext('/admin/profile')).toBe('/admin/profile')
  })

  it.each(['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '', null, undefined, 'admin'])('blocks %s', (next) => {
    expect(safeNext(next)).toBe('/admin')
  })

  it('does not loop back to login or password pages', () => {
    expect(safeNext('/admin/login?next=/x')).toBe('/admin')
    expect(safeNext('/login')).toBe('/admin')
    expect(safeNext('/reset-password?token=abc')).toBe('/admin')
  })

  it('builds a staff login URL that returns to the current page', () => {
    expect(loginUrl({ pathname: '/admin/reservations', search: '?status=PENDING' })).toBe('/admin/login?next=%2Fadmin%2Freservations%3Fstatus%3DPENDING')
  })

  it('staff and admins land on the dashboard', () => {
    expect(homeFor({ role: 'ADMIN' })).toBe('/admin')
    expect(homeFor({ role: 'STAFF' })).toBe('/admin')
  })
})
