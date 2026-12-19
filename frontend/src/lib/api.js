import axios from 'axios'

/**
 * Shared Axios instance.
 * - withCredentials: sends the httpOnly auth cookie.
 * - Unwraps the API envelope errors into a readable `err.message`.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  timeout: 20000,
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const data = err.response?.data
    if (data?.message) err.message = data.message
    err.status = err.response?.status
    err.errors = data?.errors
    if (err.status === 401) {
      window.dispatchEvent(new CustomEvent('auth:unauthorized'))
    }
    return Promise.reject(err)
  },
)

export default api
