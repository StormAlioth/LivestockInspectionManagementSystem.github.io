import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listFarms } from '../api/admin'
import { getDashboard } from '../api/dashboard'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../hooks/useApi'
import { timeAgo } from '../utils/time'

// Species cards in the order of sketch 5.3: Goat, Chicken, Cow.
const SPECIES_CARDS = [
  { key: 'GOAT', label: 'Goat', icon: '🐐' },
  { key: 'CHICKEN', label: 'Chicken', icon: '🐔' },
  { key: 'COW', label: 'Cow', icon: '🐄' },
]

const ALERT_TONE = { Sick: 'bad', 'Under treatment': 'treat', Quarantined: 'quarantine' }

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Main dashboard (sketch 5.3). Every card links to the page where that number comes from. */
export default function DashboardPage() {
  const { user } = useAuth()
  const isAdmin = user.role === 'ADMIN'
  const [farm, setFarm] = useState('')

  const farms = useApi(() => (isAdmin ? listFarms({ per_page: 100 }) : Promise.resolve({ data: [] })), [isAdmin])
  const dash = useApi(() => getDashboard(isAdmin && farm ? { farm_id: farm } : {}), [farm])

  // Tolerant reading: a missing number is shown as 0, never as a crash.
  const d = dash.data ?? {}
  const livestock = d.livestock ?? {}
  const attention = d.health?.attention ?? 0
  const byStatus = d.health?.by_status ?? {}
  const due = d.vaccination?.due_soon ?? 0
  const overdue = d.vaccination?.overdue ?? 0
  const upcoming = d.appointments?.upcoming ?? 0
  const waiting = d.appointments?.awaiting_decision ?? 0
  const alerts = d.alerts ?? []
  const canAdd = isAdmin || !user.awaiting_farm

  const sickParts = [
    byStatus.SICK ? `${byStatus.SICK} sick` : null,
    byStatus.UNDER_TREATMENT ? `${byStatus.UNDER_TREATMENT} under treatment` : null,
    byStatus.QUARANTINED ? `${byStatus.QUARANTINED} quarantined` : null,
  ].filter(Boolean)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">{isAdmin ? 'An overview of every farm.' : 'An overview of your farm.'}</p>
        </div>
        {isAdmin && (
          <select aria-label="Filter by farm" value={farm} onChange={(e) => setFarm(e.target.value)}>
            <option value="">All farms</option>
            {(farms.data?.data ?? []).map((f) => <option key={f.farm_id} value={f.farm_id}>{f.farm_name}</option>)}
          </select>
        )}
      </div>

      {user.awaiting_farm && (
        <p className="notice warning" role="status">
          Your account is active, but an administrator has not assigned a farm to you yet.
          You can add livestock as soon as that is done.
        </p>
      )}
      {dash.error && <p className="notice error" role="alert">The dashboard numbers could not be loaded. {dash.error}</p>}

      <div className="dash-species">
        {SPECIES_CARDS.map(({ key, label, icon }) => {
          const s = livestock[key] ?? { animals: 0, records: 0 }
          return (
            <Link key={key} to={`/livestock?species=${key}`} className="dash-card species" aria-label={`${label}: ${plural(s.animals, 'animal')}${key === 'CHICKEN' ? ` in ${plural(s.records, 'batch', 'batches')}` : ''}`}>
              <span className="dash-icon" aria-hidden="true">{icon}</span>
              <span className="dash-value">{s.animals}</span>
              <span className="dash-label">{label}</span>
              {key === 'CHICKEN' && <span className="dash-sub">{plural(s.records, 'batch', 'batches')}</span>}
            </Link>
          )
        })}
      </div>

      <div className="dash-actions-row">
        <Link to="/health/inspections" className="dash-card tone-bad" aria-label={`Sick: ${attention} ${attention === 1 ? 'animal needs' : 'animals need'} attention`}>
          <span className="dash-value">{attention}</span>
          <span className="dash-label">Sick</span>
          <span className="dash-sub">{sickParts.length ? sickParts.join(', ') : 'none right now'}</span>
        </Link>
        <Link to="/health/vaccinations" className="dash-card tone-warn" aria-label={`Vaccination: ${d.vaccination?.needs_action ?? 0} need action`}>
          <span className="dash-value">{d.vaccination?.needs_action ?? 0}</span>
          <span className="dash-label">Vaccination</span>
          <span className="dash-sub">{due} due soon, {overdue} overdue</span>
        </Link>
        <Link to="/health/vaccinations" className="dash-card tone-ok" aria-label={`Vet visit: ${upcoming} coming up`}>
          <span className="dash-value">{upcoming}</span>
          <span className="dash-label">Vet Visit</span>
          <span className="dash-sub">{waiting} waiting for approval</span>
        </Link>
      </div>

      <div className="dash-panels">
        <section className="card" aria-labelledby="quick-actions">
          <h2 id="quick-actions">Quick Action</h2>
          <div className="quick-grid">
            {canAdd
              ? <Link to="/livestock?add=1" className="quick">+ New livestock</Link>
              : <span className="quick disabled" aria-disabled="true" title="An administrator must assign your farm first">+ New livestock</span>}
            <Link to="/health/inspections" className="quick">Health</Link>
            <Link to="/health/vaccinations?new=1" className="quick">Vet appointment</Link>
            <Link to="/reports" className="quick">Report</Link>
          </div>
        </section>

        <section className="card" aria-labelledby="recent-alerts">
          <div className="section-head">
            <h2 id="recent-alerts">Recent Alert</h2>
            <Link to="/notifications">View notifications &rarr;</Link>
          </div>
          {alerts.length === 0
            ? <p className="muted">No alerts. Everything looks fine.</p>
            : (
              <ul className="alert-list">
                {alerts.map((a, i) => (
                  <li key={`${a.type}-${a.livestock_id}-${i}`}>
                    <Link to={`/livestock/${a.livestock_id}`}>
                      <strong>{a.tag_code}</strong>
                      <span className={`status status-${a.type === 'HEALTH' ? ALERT_TONE[a.label] ?? 'warn' : 'warn'}`}>{a.label}</span>
                      <span className="muted">{timeAgo(a.at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>

      {isAdmin && d.admin && (
        <section className="card" aria-labelledby="admin-tasks">
          <h2 id="admin-tasks">Admin tasks</h2>
          <ul className="task-list">
            <li>
              <Link to="/health/vaccinations">{plural(waiting, 'vaccination request')} waiting for your decision</Link>
              {waiting === 0 && <span className="muted"> (all clear)</span>}
            </li>
            <li>
              <Link to="/admin/users">{plural(d.admin.farmers_waiting, 'farmer')} waiting for a farm</Link>
              {d.admin.farmers_waiting === 0 && <span className="muted"> (all clear)</span>}
            </li>
          </ul>
        </section>
      )}
    </>
  )
}
