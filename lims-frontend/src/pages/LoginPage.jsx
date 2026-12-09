import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import { describeError } from '../api/client'
import { useAuth } from '../auth/AuthContext'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [loginName, setLoginName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(loginName.trim(), password)
      navigate(location.state?.from?.pathname ?? '/', { replace: true })
    } catch (err) {
      const { fields, message } = describeError(err)
      setError(fields.login || message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to manage your livestock.">
      {location.state?.registered && (
        <p className="notice success" role="status">Account created. Please sign in.</p>
      )}
      <form onSubmit={onSubmit} noValidate>
        <Field label="Email or Username" value={loginName} autoComplete="username"
               onChange={(e) => setLoginName(e.target.value)} required />
        <Field label="Password" type="password" value={password} autoComplete="current-password"
               onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="notice error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy || !loginName || !password}>
          {busy ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
      <p className="switch">Don&apos;t have an account? <Link to="/register">Sign up</Link></p>
    </AuthLayout>
  )
}
