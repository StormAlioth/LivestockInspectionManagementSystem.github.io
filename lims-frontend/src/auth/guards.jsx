import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'

/** Only logged-in users get through. Add role="ADMIN" to restrict a page to admins. */
export function RequireAuth({ role, children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <p className="page-loading">Loading...</p>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (role && user.role !== role) return <Navigate to="/" replace />
  return children
}

/** For the login and register pages: already logged-in users are sent to the dashboard. */
export function GuestOnly({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <p className="page-loading">Loading...</p>
  if (user) return <Navigate to="/" replace />
  return children
}
