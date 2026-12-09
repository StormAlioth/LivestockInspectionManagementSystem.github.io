import { parseDateTime } from './format'

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'} ago`

/** "just now", "5 minutes ago", "2 hours ago", "3 days ago", then a plain date after a week (sketch 5.7). */
export function timeAgo(value, now = new Date()) {
  const then = parseDateTime(value)
  if (!then) return ''

  const seconds = Math.floor((now - then) / 1000)
  if (seconds < 45) return 'just now'                       // also covers clocks that are a few seconds apart

  const minutes = Math.max(1, Math.floor(seconds / 60))
  if (minutes < 60) return plural(minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return plural(hours, 'hour')
  const days = Math.floor(hours / 24)
  if (days < 7) return plural(days, 'day')

  return then.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' })
}
