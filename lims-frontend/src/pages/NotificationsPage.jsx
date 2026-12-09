import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Pagination from '../components/Pagination'
import { describeError } from '../api/client'
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../api/notifications'
import { useNotifications } from '../context/NotificationsContext'
import { useApi } from '../hooks/useApi'
import { NOTIFICATION_ICONS, NOTIFICATION_TABS, notificationTarget } from '../utils/notifications'
import { timeAgo } from '../utils/time'

/** Notification page (sketch 5.7): "Stay updated with important activities". */
export default function NotificationsPage() {
  const navigate = useNavigate()
  const { counts, refresh } = useNotifications()
  const [tab, setTab] = useState('')
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [flash, setFlash] = useState(null)

  const list = useApi(() => listNotifications({ category: tab || undefined, page, per_page: 10 }), [tab, page, reloadKey])
  const items = list.data?.data ?? []
  const unreadHere = tab ? counts.by_category[tab] ?? 0 : counts.total

  const changeTab = (key) => { setTab(key); setPage(1); setFlash(null) }
  const reload = () => { setReloadKey((k) => k + 1); refresh() }

  async function open(n) {
    if (!n.is_read) {
      try { await markNotificationRead(n.notification_id) } catch { /* opening still works */ }
      refresh()
    }
    const target = notificationTarget(n)
    if (target) navigate(target)
    else reload()
  }

  async function markAll() {
    try {
      const { updated } = await markAllNotificationsRead(tab || undefined)
      setFlash({ type: 'success', text: updated === 1 ? '1 notification marked as read.' : `${updated} notifications marked as read.` })
      reload()
    } catch (err) {
      setFlash({ type: 'error', text: describeError(err).message })
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Notifications</h1>
          <p className="muted">Stay updated with important activities.</p>
        </div>
        <button type="button" className="secondary" onClick={markAll} disabled={unreadHere === 0}>Mark all as read</button>
      </div>

      {flash && <p className={`notice ${flash.type === 'success' ? 'success' : 'error'}`} role="status">{flash.text}</p>}

      <div className="notif-tabs" role="tablist" aria-label="Notification types">
        {NOTIFICATION_TABS.map((t) => {
          const n = t.key ? counts.by_category[t.key] ?? 0 : counts.total
          return (
            <button key={t.key || 'all'} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'active' : ''} onClick={() => changeTab(t.key)}>
              {t.label}{n > 0 && <span className="tab-count" aria-label={`${n} unread`}>{n}</span>}
            </button>
          )
        })}
      </div>

      {list.error && <p className="notice error" role="alert">{list.error}</p>}

      <section className="card notif-card" aria-label="Notification list">
        {!list.loading && items.length === 0 && !list.error && (
          <p className="muted notif-empty">{tab ? 'No notifications in this tab.' : 'You have no notifications.'}</p>
        )}
        <ul className="notif-list">
          {items.map((n) => (
            <li key={n.notification_id}>
              <button type="button" className={`notif${n.is_read ? '' : ' unread'}`} onClick={() => open(n)}>
                <span className="notif-icon" aria-hidden="true">{NOTIFICATION_ICONS[n.category]}</span>
                <span className="notif-body">
                  <strong>{n.title}</strong>
                  {n.message && <span>{n.message}</span>}
                </span>
                <span className="notif-when">{timeAgo(n.created_at)}</span>
                {!n.is_read && <span className="unread-dot" role="img" aria-label="Unread" />}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <Pagination page={list.data?.current_page ?? 1} lastPage={list.data?.last_page ?? 1} total={list.data?.total ?? 0} onPage={setPage} />
    </>
  )
}
