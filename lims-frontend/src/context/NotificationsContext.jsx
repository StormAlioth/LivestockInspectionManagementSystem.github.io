import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { getUnreadCount } from '../api/notifications'

const EMPTY = { total: 0, by_category: {} }
const NotificationsContext = createContext({ counts: EMPTY, refresh: () => {} })

/**
 * Keeps the unread numbers for the bell and the tabs. They are re-read every minute, whenever the
 * browser tab becomes visible again, and whenever a page calls refresh() after changing something.
 */
export function NotificationsProvider({ children, intervalMs = 60000 }) {
  const [counts, setCounts] = useState(EMPTY)

  const refresh = useCallback(async () => {
    try {
      const c = await getUnreadCount()
      setCounts({ total: Number(c?.total) || 0, by_category: c?.by_category ?? {} })
    } catch {
      // a failed refresh keeps the last numbers; the bell must never break the page
    }
  }, [])

  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, intervalMs)
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [refresh, intervalMs])

  const value = useMemo(() => ({ counts, refresh }), [counts, refresh])
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export function useNotifications() {
  return useContext(NotificationsContext)
}
