// Tabs, icons and where a notification leads (sketch 5.7).

export const NOTIFICATION_TABS = [
  { key: '', label: 'All' },
  { key: 'INSPECTION', label: 'Inspection' },
  { key: 'VACCINATION', label: 'Vaccination' },
  { key: 'DISEASE_ALERT', label: 'Disease Alert' },
  { key: 'VET', label: 'Vet' },
  { key: 'SYSTEM', label: 'System' },
]

export const NOTIFICATION_ICONS = { INSPECTION: '📋', VACCINATION: '💉', DISEASE_ALERT: '⚠️', VET: '🩺', SYSTEM: '🔔' }

/** The page a notification is about, or null when it is only information. */
export function notificationTarget(n) {
  switch (n.related_type) {
    case 'LIVESTOCK':     return n.related_id ? `/livestock/${n.related_id}` : null
    case 'DISEASE_CASE':  return '/health/diseases'
    case 'APPOINTMENT':   return '/health/vaccinations'
    case 'USER':          return '/admin/users'
    case 'FARM':          return '/livestock'
    default:              return null
  }
}
