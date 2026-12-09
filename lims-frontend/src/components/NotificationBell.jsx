import { Link } from 'react-router-dom'
import { useNotifications } from '../context/NotificationsContext'

/** The bell in the top bar. A red number shows how many notifications are unread. */
export default function NotificationBell() {
  const { counts } = useNotifications()
  const total = counts.total

  return (
    <Link to="/notifications" className="bell" aria-label={total ? `Notifications, ${total} unread` : 'Notifications'}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z" /><path d="M10 20a2 2 0 0 0 4 0" />
      </svg>
      {total > 0 && <span className="bell-badge" aria-hidden="true">{total > 99 ? '99+' : total}</span>}
    </Link>
  )
}
