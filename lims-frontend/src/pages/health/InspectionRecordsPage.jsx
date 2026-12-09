import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Pagination from '../../components/Pagination'
import StatusBadge from '../../components/StatusBadge'
import SummaryCard from '../../components/SummaryCard'
import { describeError } from '../../api/client'
import { listFarms } from '../../api/admin'
import { getInspectionSummary, listInspections } from '../../api/health'
import { useAuth } from '../../auth/AuthContext'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { formatDateTime } from '../../utils/format'
import { SPECIES, STATUSES, formatWeight } from '../../utils/livestock'
import RecordInspectionModal from './RecordInspectionModal'

/** Health Management > Inspection Records (sketch 5.8, LIMS_03_01). */
export default function InspectionRecordsPage() {
  const { user } = useAuth()
  const isAdmin = user.role === 'ADMIN'
  const [filters, setFilters] = useState({ search: '', species: '', status: '', date_from: '', date_to: '', farm_id: '' })
  const [page, setPage] = useState(1)
  const [summary, setSummary] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [flash, setFlash] = useState('')
  const [farms, setFarms] = useState([])
  const [inspecting, setInspecting] = useState(null)

  const search = useDebouncedValue(filters.search, 300)
  const dateProblem = filters.date_from && filters.date_to && filters.date_from > filters.date_to
    ? 'The "from" date is after the "to" date.' : ''

  useEffect(() => {
    if (!isAdmin) return undefined
    let cancelled = false
    listFarms({ per_page: 100 }).then((res) => { if (!cancelled) setFarms(res.data ?? []) }).catch(() => {})
    return () => { cancelled = true }
  }, [isAdmin])

  // The four cards. They are re-read after every change so they never show old numbers (03_01_05).
  useEffect(() => {
    let cancelled = false
    getInspectionSummary({ species: filters.species || undefined, farm_id: filters.farm_id || undefined })
      .then((s) => { if (!cancelled) setSummary(s) })
      .catch(() => { if (!cancelled) setSummary(null) })
    return () => { cancelled = true }
  }, [filters.species, filters.farm_id, reloadKey])

  useEffect(() => {
    if (dateProblem) return undefined
    let cancelled = false
    setLoading(true)
    listInspections({
      page,
      search: search || undefined,
      species: filters.species || undefined,
      status: filters.status || undefined,
      date_from: filters.date_from || undefined,
      date_to: filters.date_to || undefined,
      farm_id: filters.farm_id || undefined,
    })
      .then((data) => { if (!cancelled) { setResult(data); setLoadError('') } })
      .catch((err) => { if (!cancelled) setLoadError(describeError(err).message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [page, search, filters.species, filters.status, filters.date_from, filters.date_to, filters.farm_id, reloadKey, dateProblem])

  const change = (name) => (e) => { setFilters((f) => ({ ...f, [name]: e.target.value })); setPage(1) }
  const rows = result?.data ?? []

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="section-title">Inspection Records</h2>
          <p className="muted">Health status and last inspection of every animal.</p>
        </div>
        <Link to="/health/inspections/scan" className="button-link primary-look">Scan cow QR</Link>
      </div>

      {flash && <p className="notice success" role="status">{flash}</p>}

      <div className="summary-cards">
        <SummaryCard label="Total Animals" value={summary?.total} />
        <SummaryCard label="Healthy" value={summary?.healthy} tone="ok" />
        <SummaryCard label="Under Observation" value={summary?.under_observation} tone="warn" />
        <SummaryCard label="Attention" value={summary?.attention} tone="bad" />
      </div>

      <div className="toolbar">
        <input type="search" aria-label="Search animals" placeholder="Search ID, name or breed"
               value={filters.search} onChange={change('search')} />
        <select aria-label="Filter by species" value={filters.species} onChange={change('species')}>
          <option value="">All species</option>
          {Object.entries(SPECIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select aria-label="Filter by health status" value={filters.status} onChange={change('status')}>
          <option value="">All statuses</option>
          {Object.entries(STATUSES).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
        </select>
        {isAdmin && (
          <select aria-label="Filter by farm" value={filters.farm_id} onChange={change('farm_id')}>
            <option value="">All farms</option>
            {farms.map((f) => <option key={f.farm_id} value={f.farm_id}>{f.farm_name}</option>)}
          </select>
        )}
        <label className="date-filter">Last inspected from
          <input type="date" value={filters.date_from} onChange={change('date_from')} />
        </label>
        <label className="date-filter">to
          <input type="date" value={filters.date_to} onChange={change('date_to')} />
        </label>
      </div>

      {dateProblem && <p className="notice error" role="alert">{dateProblem}</p>}
      {loadError && <p className="notice error" role="alert">{loadError}</p>}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th><th>Name</th><th>Species</th><th>Weight</th><th>Health status</th><th>Last inspected</th>
              {isAdmin && <th>Farm</th>}<th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.livestock_id}>
                <td><Link to={`/livestock/${a.livestock_id}`}>{a.tag_code}</Link></td>
                <td>{a.name ?? '-'}</td>
                <td>{SPECIES[a.species]}</td>
                <td>{formatWeight(a.latest_weight_kg)}</td>
                <td><StatusBadge status={a.health_status} /></td>
                <td>{a.last_inspected_at ? formatDateTime(a.last_inspected_at) : <span className="chip warning">Never</span>}</td>
                {isAdmin && <td>{a.farm_name}</td>}
                <td className="actions">
                  <button type="button" className="secondary small" aria-label={`Record inspection for ${a.tag_code}`} onClick={() => setInspecting(a)}>Record inspection</button>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && !loadError && !dateProblem && (
              <tr><td colSpan={isAdmin ? 8 : 7} className="empty">No records found.</td></tr>
            )}
          </tbody>
        </table>
        {loading && <p className="muted table-loading">Loading...</p>}
      </div>

      <Pagination page={result?.current_page ?? 1} lastPage={result?.last_page ?? 1} total={result?.total ?? 0} onPage={setPage} />

      {inspecting && (
        <RecordInspectionModal
          animal={inspecting}
          onClose={() => setInspecting(null)}
          onSaved={(_updated, text) => { setInspecting(null); setFlash(text); setReloadKey((k) => k + 1) }}
        />
      )}
    </>
  )
}
