import { SPECIES, STATUSES, formatAge, formatDate, formatWeight } from './livestock'
import { formatDateTime } from './format'

/**
 * Turns the data the server sends into ONE description of a report: summary cards, charts and tables.
 * The page, the PDF and the CSV file are all drawn from this same description, so a download can never
 * differ from what was shown on screen (LIMS_04_05_01).
 */

const NONE = '\u2013'                                  // an en dash for "no value" (safe in spreadsheets, unlike a plain "-")
const text = (v) => (v === null || v === undefined || v === '' ? NONE : String(v))
const date = (v) => (v ? formatDate(String(v).slice(0, 10)) : NONE)
const species = (code) => SPECIES[code] ?? code

export const REPORT_TITLES = { livestock: 'Livestock Report', health: 'Health Report', vaccination: 'Vaccination Report' }

export const PERIOD_NOTES = {
  livestock: 'The dates select animals by the day they were acquired. Leave them empty to include every animal.',
  health: 'The health picture is as of now. The dates apply to the period figures (cases reported and recovered, inspections done).',
  vaccination: 'The dates apply to vaccinations given. Boosters and appointments are as of now.',
}

function meta(report) {
  const f = report.filters
  const period = f.date_from || f.date_to ? `${f.date_from ? date(f.date_from) : 'the start'} to ${f.date_to ? date(f.date_to) : 'today'}` : 'All time'
  return [
    ['Farm', report.farm_label],
    ['Species', f.species ? species(f.species) : 'All species'],
    ['Period', period],
    ['Generated', formatDateTime(report.generated_at)],
  ]
}

function livestock(report) {
  const s = report.summary
  return {
    cards: [
      { label: 'Total animals', value: s.total_animals, tone: 'neutral' },
      { label: 'Cows', value: s.cows, tone: 'ok' },
      { label: 'Goats', value: s.goats, tone: 'ok' },
      { label: 'Chickens (birds)', value: s.chickens, tone: 'ok' },
    ],
    charts: [
      { title: 'Livestock by species', kind: 'donut', items: report.by_species.map((x) => ({ label: x.label, value: x.animals })) },
      { title: 'By age group', kind: 'bars', items: report.by_age_group.map((x) => ({ label: x.label, value: x.animals })) },
      { title: 'By farm location', kind: 'bars', items: report.by_location.map((x) => ({ label: x.location, value: x.animals })) },
    ],
    tables: [
      { title: 'By species', head: ['Species', 'Animals', 'Records'], rows: report.by_species.map((x) => [x.label, x.animals, x.records]) },
      { title: 'By age group', head: ['Age group', 'Animals', 'Records'], rows: report.by_age_group.map((x) => [x.label, x.animals, x.records]) },
      { title: 'By farm location', empty: 'No animals match these filters.', head: ['Location', 'Farm', 'Animals', 'Records'], rows: report.by_location.map((x) => [x.location, x.farm_name, x.animals, x.records]) },
      {
        title: 'Animal list', empty: 'No animals match these filters.', truncated: report.truncated,
        head: ['ID / Batch', 'Name', 'Species', 'Breed', 'Gender', 'Animals', 'Age', 'Acquired', 'Weight', 'Health', 'Location', 'Farm'],
        rows: report.animals.map((a) => [
          a.tag_code, text(a.name), species(a.species), a.breed, a.gender ? (a.gender === 'MALE' ? 'Male' : 'Female') : NONE, a.quantity,
          formatAge(a.birth_date), date(a.acquisition_date), a.latest_weight_kg === null ? NONE : formatWeight(a.latest_weight_kg),
          STATUSES[a.health_status]?.label ?? a.health_status, text(a.location), a.farm_name,
        ]),
      },
    ],
  }
}

function health(report) {
  const s = report.summary
  const label = (code) => STATUSES[code]?.label ?? code
  const sev = (code) => ({ MILD: 'Mild', MODERATE: 'Moderate', SEVERE: 'Severe' }[code] ?? code)
  const caseStatus = (code) => ({ WARNING: 'Warning', UNDER_TREATMENT: 'Under treatment', RECOVERED: 'Recovered' }[code] ?? code)
  return {
    cards: [
      { label: 'Total animals', value: s.total, tone: 'neutral' },
      { label: 'Healthy', value: s.healthy, tone: 'ok' },
      { label: 'Under observation', value: s.under_observation, tone: 'warn' },
      { label: 'Sick', value: s.sick, tone: 'bad' },
      { label: 'Under treatment', value: s.under_treatment, tone: 'treat' },
      { label: 'Quarantined', value: s.quarantined, tone: 'quarantine' },
    ],
    charts: [
      { title: 'Health status', kind: 'bars', items: Object.keys(STATUSES).map((code) => ({ label: label(code), value: report.by_status[code] ?? 0, tone: STATUSES[code].tone })) },
    ],
    tables: [
      {
        title: 'Animals needing attention', empty: 'No animals need attention right now.',
        head: ['ID / Batch', 'Name', 'Species', 'Status', 'Since', 'Disease', 'Farm'],
        rows: report.sick_animals.map((a) => [a.tag_code, text(a.name), species(a.species), label(a.health_status), date(a.since), text(a.disease), a.farm_name]),
      },
      {
        title: 'Active disease occurrences', empty: 'No active disease cases.',
        head: ['Disease / symptom', 'Open cases', 'Severe', 'Moderate', 'Mild'],
        rows: report.active_diseases.map((d) => [d.disease_name, d.cases, d.severe, d.moderate, d.mild]),
      },
      {
        title: 'Active disease cases', empty: 'No active disease cases.',
        head: ['Disease / symptom', 'Animal', 'Species', 'Severity', 'Status', 'Reported'],
        rows: report.active_cases.map((c) => [c.disease_name, `${c.tag_code}${c.name ? ` (${c.name})` : ''}`, species(c.species), sev(c.severity), caseStatus(c.status), date(c.reported_on)]),
      },
      {
        title: 'Period figures', head: ['Measure', 'Number'],
        rows: [['Disease cases reported', report.period.cases_reported], ['Disease cases recovered', report.period.cases_recovered], ['Inspections done', report.period.inspections]],
      },
    ],
  }
}

function vaccination(report) {
  const s = report.summary
  return {
    cards: [
      { label: 'Completed', value: s.completed, tone: 'ok' },
      { label: 'Due soon', value: s.due_soon, tone: 'warn' },
      { label: 'Scheduled', value: s.scheduled, tone: 'neutral' },
      { label: 'Overdue', value: s.overdue, tone: 'bad' },
    ],
    charts: [
      {
        title: 'Vaccination status', kind: 'donut',
        items: [
          { label: 'Completed', value: s.completed, tone: 'ok' }, { label: 'Due soon', value: s.due_soon, tone: 'warn' },
          { label: 'Scheduled', value: s.scheduled, tone: 'neutral' }, { label: 'Overdue', value: s.overdue, tone: 'bad' },
        ],
      },
    ],
    tables: [
      {
        title: 'Upcoming vaccinations', empty: 'Nothing is due or scheduled.',
        head: ['Type', 'Animal', 'Vaccine', 'Date', 'Detail'],
        rows: report.upcoming.map((u) => [u.kind, `${u.tag_code}${u.name ? ` (${u.name})` : ''}`, u.vaccine, date(u.date), u.detail]),
      },
      {
        title: 'Overdue boosters', empty: 'No overdue boosters.',
        head: ['Animal', 'Vaccine', 'Booster was due', 'Days overdue'],
        rows: report.overdue.map((o) => [`${o.tag_code}${o.name ? ` (${o.name})` : ''}`, o.vaccine, date(o.booster_due_date), o.days_overdue]),
      },
      {
        title: 'Vaccinations given', empty: 'No vaccinations were given in this period.',
        head: ['Animal', 'Vaccine', 'Date given', 'Dosage', 'Given by', 'Next booster'],
        rows: report.completed.map((c) => [`${c.tag_code}${c.name ? ` (${c.name})` : ''}`, c.vaccine, date(c.administered_on), text(c.dosage), text(c.administered_by), c.booster_due_date ? date(c.booster_due_date) : 'None needed']),
      },
    ],
  }
}

const BUILDERS = { livestock, health, vaccination }

export function buildReportModel(report) {
  const body = BUILDERS[report.type](report)
  return { type: report.type, title: REPORT_TITLES[report.type], meta: meta(report), periodNote: PERIOD_NOTES[report.type], ...body }
}

/** "LIMS_Health_Report_2026-10-17" (no extension). */
export function reportFileName(model, now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `LIMS_${model.title.replace(/ /g, '_')}_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
