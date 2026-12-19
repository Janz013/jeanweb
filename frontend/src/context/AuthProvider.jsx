import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import { AuthContext } from './auth'

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')

  const applyUser = useCallback((u) => {
    setUser(u)
    setStatus(u ? 'authenticated' : 'anonymous')
  }, [])

  const refresh = useCallback(async () => {
    try {
      const res = await api.get('/auth/me')
      applyUser(res.data.data)
      return res.data.data
    } catch {
      applyUser(null)
      return null
    }
  }, [applyUser])

  // Who is logged in? (cookie is sent automatically)
  useEffect(() => {
    let active = true
    api
      .get('/auth/me')
      .then((res) => active && applyUser(res.data.data))
      .catch(() => active && applyUser(null))
    return () => {
      active = false
    }
  }, [applyUser])

  // Any 401 from the API means the session ended (expired, logged out elsewhere, suspended).
  useEffect(() => {
    const onUnauthorized = () => applyUser(null)
    window.addEventListener('auth:unauthorized', onUnauthorized)
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized)
  }, [applyUser])

  const login = useCallback(
    async ({ email, password, rememberMe }) => {
      const res = await api.post('/auth/login', { email, password, rememberMe: Boolean(rememberMe) })
      applyUser(res.data.data)
      return res.data.data
    },
    [applyUser],
  )

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      applyUser(null)
    }
  }, [applyUser])

  const value = useMemo(
    () => ({ user, status, login, logout, refresh, setUser: applyUser }),
    [user, status, login, logout, refresh, applyUser],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
