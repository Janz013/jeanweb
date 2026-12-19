import { vi } from 'vitest'

/**
 * Route-based fake for the axios instance. `routes` maps a path (or a function
 * of path/params) to a response body ({ data, meta }) or an Error to reject with.
 */
export function apiError(status, message, errors) {
  const err = new Error(message)
  err.status = status
  err.errors = errors
  return err
}

export function mockGet(api, routes) {
  api.get.mockImplementation(async (path, config = {}) => {
    const handler = routes[path]
    if (handler === undefined) throw apiError(404, `No mock for ${path}`)
    const body = typeof handler === 'function' ? handler(config.params ?? {}) : handler
    if (body instanceof Error) throw body
    return { data: { success: true, ...body } }
  })
}

export function createApiMock() {
  return { default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { baseURL: '/api' } } }
}
