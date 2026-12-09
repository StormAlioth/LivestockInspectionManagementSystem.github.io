import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api, { getCsrfCookie } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)   // true until we know whether a session exists

  // On every page load, ask the backend who is logged in (the cookie survives a refresh).
  useEffect(() => {
    let cancelled = false
    api.get('/api/me')
      .then((res) => { if (!cancelled) setUser(res.data.user) })
      .catch(() => { if (!cancelled) setUser(null) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  // The API client announces expired sessions; drop the user so the guards send them to the login page.
  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  const login = useCallback(async (loginName, password) => {
    await getCsrfCookie()
    const res = await api.post('/api/login', { login: loginName, password })
    setUser(res.data.user)
    return res.data.user
  }, [])

  const register = useCallback(async (fields) => {
    await getCsrfCookie()
    await api.post('/api/register', fields)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/api/logout')
    } catch {
      // already logged out on the server: nothing more to do
    } finally {
      setUser(null)
    }
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
