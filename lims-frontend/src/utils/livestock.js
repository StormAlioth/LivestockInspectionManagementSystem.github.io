// Labels and date helpers shared by the livestock pages.

export const SPECIES = { COW: 'Cow', GOAT: 'Goat', CHICKEN: 'Chicken' }
export const AGE_UNITS = { DAYS: 'Days', WEEKS: 'Weeks', MONTHS: 'Months', YEARS: 'Years' }
export const LOCATION_TYPES = { BARN: 'Barn', PASTURE: 'Pasture', COOP: 'Coop', OTHER: 'Other' }

// tone drives the badge colour (see index.css)
export const STATUSES = {
  HEALTHY:           { label: 'Healthy',           tone: 'ok' },
  UNDER_OBSERVATION: { label: 'Under observation', tone: 'warn' },
  SICK:              { label: 'Sick',              tone: 'bad' },
  UNDER_TREATMENT:   { label: 'Under treatment',   tone: 'treat' },
  QUARANTINED:       { label: 'Quarantined',       tone: 'quarantine' },
}

/** 'YYYY-MM-DD' -> a Date at local midnight (avoids the off-by-one-day you get from new Date('YYYY-MM-DD')). */
export function parseDate(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayISO(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function formatDate(iso) {
  if (!iso) return '-'
  return parseDate(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Splits a birth date into the most natural unit: years (from 2), months (from 3), weeks (from 2), else days. */
export function ageParts(birthDate, now = new Date()) {
  const birth = parseDate(birthDate)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.max(0, Math.round((today - birth) / 86400000))

  let months = (today.getFullYear() - birth.getFullYear()) * 12 + (today.getMonth() - birth.getMonth())
  if (today.getDate() < birth.getDate()) months -= 1
  months = Math.max(0, months)

  if (months >= 24) return { value: Math.floor(months / 12), unit: 'YEARS', extraMonths: months % 12 }
  if (months >= 3) return { value: months, unit: 'MONTHS', extraMonths: 0 }
  if (days >= 14) return { value: Math.floor(days / 7), unit: 'WEEKS', extraMonths: 0 }
  return { value: days, unit: 'DAYS', extraMonths: 0 }
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** "2 years 4 months", "8 months", "10 weeks", "5 days" */
export function formatAge(birthDate, now = new Date()) {
  if (!birthDate) return '-'
  const { value, unit, extraMonths } = ageParts(birthDate, now)
  const word = { YEARS: 'year', MONTHS: 'month', WEEKS: 'week', DAYS: 'day' }[unit]
  return unit === 'YEARS' && extraMonths ? `${plural(value, word)} ${plural(extraMonths, 'month')}` : plural(value, word)
}

export function formatWeight(kg) {
  return kg === null || kg === undefined ? '-' : `${Number(kg).toLocaleString('en-MY', { maximumFractionDigits: 2 })} kg`
}
