/** Turns the database's "YYYY-MM-DD HH:MM:SS" (space, no time zone) and ISO strings into a Date; null if unreadable. */
export function parseDateTime(value) {
  if (!value) return null
  const text = typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:/.test(value) ? value.replace(' ', 'T') : value
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDateTime(value) {
  if (!value) return '-'
  const text = typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:/.test(value) ? value.replace(' ', 'T') : value
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' })
}

/** Shows only the last 4 characters of an ID number in tables (full number only inside the edit form). */
export function maskId(value) {
  if (!value) return '-'
  return value.length <= 4 ? value : '*'.repeat(value.length - 4) + value.slice(-4)
}
