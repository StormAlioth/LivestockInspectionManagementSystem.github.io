import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { NotificationsProvider } from '../context/NotificationsContext'
import NotificationBell from './NotificationBell'

// Side menu from the UI sketch (5.3). "User Management" is for admins only.
const MENU = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/livestock', label: 'Livestock Record' },
  { to: '/health', label: 'Health & Medical' },
  { to: '/reports', label: 'Report' },
  { to: '/admin/users', label: 'User Management', role: 'ADMIN' },
  { to: '/admin/farms', label: 'Farm Management', role: 'ADMIN' },
]

export default function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function signOut() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <NotificationsProvider>
    <div className="shell">
      <nav className="sidebar" aria-label="Main menu">
        <div className="brand"><span className="brand-mark">L</span> LIMS</div>
        <ul>
          {MENU.filter((item) => !item.role || item.role === user.role).map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end}>{item.label}</NavLink>
            </li>
          ))}
        </ul>
        <div className="sidebar-bottom">
          <button type="button" className="link-button" onClick={signOut}>Logout</button>
        </div>
      </nav>
      <div className="content">
        <header className="topbar">
          <NotificationBell />
          <span className="user-chip">
            {user.full_name} <span className={`role role-${user.role.toLowerCase()}`}>{user.role}</span>
          </span>
        </header>
        <div className="page"><Outlet /></div>
      </div>
    </div>
    </NotificationsProvider>
  )
}
