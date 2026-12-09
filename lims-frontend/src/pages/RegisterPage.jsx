import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import { describeError } from '../api/client'
import { useAuth } from '../auth/AuthContext'

const EMPTY = { full_name: '', email: '', username: '', password: '', password_confirmation: '' }

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))

  async function onSubmit(event) {
    event.preventDefault()
    setFormError('')

    // Quick check in the browser; the server repeats every check.
    if (form.password !== form.password_confirmation) {
      setErrors({ password_confirmation: 'The passwords do not match.' })
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await register({ ...form, full_name: form.full_name.trim(), email: form.email.trim(), username: form.username.trim() })
      navigate('/login', { replace: true, state: { registered: true } })
    } catch (err) {
      const { fields, message } = describeError(err)
      setErrors(fields)
      if (Object.keys(fields).length === 0) setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="Create Your Account" subtitle="Join LIMS to manage your livestock easily.">
      <form onSubmit={onSubmit} noValidate>
        <Field label="Full Name" value={form.full_name} onChange={set('full_name')} error={errors.full_name} autoComplete="name" required />
        <Field label="Email" type="email" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" required />
        <Field label="Username" value={form.username} onChange={set('username')} error={errors.username} autoComplete="username" required />
        <Field label="Password" type="password" value={form.password} onChange={set('password')} error={errors.password} autoComplete="new-password" required />
        <p className="hint">At least 8 characters, with upper and lower case letters and a number.</p>
        <Field label="Confirm Password" type="password" value={form.password_confirmation} onChange={set('password_confirmation')} error={errors.password_confirmation} autoComplete="new-password" required />
        {formError && <p className="notice error" role="alert">{formError}</p>}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Creating account...' : 'Sign up'}</button>
      </form>
      <p className="switch">Already have an account? <Link to="/login">Sign in</Link></p>
    </AuthLayout>
  )
}
