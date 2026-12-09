import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ConfirmDialog from '../../components/ConfirmDialog'
import Pagination from '../../components/Pagination'
import StatusBadge from '../../components/StatusBadge'
import { describeError } from '../../api/client'
import { listFarms } from '../../api/admin'
import { deleteLivestock, listLivestock } from '../../api/livestock'
import { useAuth } from '../../auth/AuthContext'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { SPECIES, STATUSES, formatAge, formatWeight } from '../../utils/livestock'
import LivestockFormModal from './LivestockFormModal'

/** Manage Livestock Records (sketch 5.4, LIMS_02_01). */
export default function LivestockPage() {
  const { user } = useAuth()
  const isAdmin = user.role === 'ADMIN'
  const [params, setParams] = useSearchParams()
  const startSpecies = SPECIES[params.get('species')] ? params.get('species') : ''      // from a dashboard card
  const [filters, setFilters] = useState({ search: '', species: startSpecies, status: '', farm_id: '' })
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [flash, setFlash] = useState(null)
  const [farms, setFarms] = useState([])
  const canAddNow = isAdmin || !user.awaiting_farm
  const [adding, setAdding] = useState(params.get('add') === '1' && canAddNow)               // from the dashboard's Quick Action
  const [editing, setEditing] = useState(null)     // the animal being edited
  const [deleting, setDeleting] = useState(null)   // the animal about to be deleted
  const [busy, setBusy] = useState(false)

  const search = useDebouncedValue(filters.search, 300)
  const canAdd = canAddNow

  // The one-time instructions in the address were used above; remove them so a refresh does not repeat them.
  useEffect(() => {
    if (params.has('add') || params.has('species')) setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!isAdmin) return undefined
    let cancelled = false
    listFarms({ per_page: 100 }).then((res) => { if (!cancelled) setFarms(res.data ?? []) }).catch(() => {})
    return () => { cancelled = true }
  }, [isAdmin])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listLivestock({
      page,
      search: search || undefined,
      species: filters.species || undefined,
      status: filters.status || undefined,
      farm_id: filters.farm_id || undefined,
    })
      .then((data) => { if (!cancelled) { setResult(data); setLoadError('') } })
      .catch((err) => { if (!cancelled) setLoadError(describeError(err).message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [page, search, filters.species, filters.status, filters.farm_id, reloadKey])

  const changeFilter = (name) => (e) => { setFilters((f) => ({ ...f, [name]: e.target.value })); setPage(1) }
  const reload = () => setReloadKey((k) => k + 1)

  async function confirmDelete() {
    setBusy(true)
    try {
      await deleteLivestock(deleting.livestock_id)
      setFlash({ type: 'success', text: `${deleting.tag_code} has been deleted.` })
      reload()
    } catch (err) {
      setFlash({ type: 'error', text: describeError(err).message })
    } finally {
      setBusy(false)
      setDeleting(null)
    }
  }

  const rows = result?.data ?? []
  const columns = isAdmin ? 10 : 9

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Manage Livestock Records</h1>
          <p className="muted">{isAdmin ? 'All farms.' : 'Your farm\u2019s cows, goats and chicken batches.'}</p>
        </div>
        {canAdd && <button type="button" className="primary inline" onClick={() => setAdding(true)}>+ Add livestock</button>}
      </div>

      {!isAdmin && user.awaiting_farm && (
        <p className="notice warning" role="status">
          An administrator has not assigned a farm to your account yet, so there is nothing to show and you cannot add livestock.
        </p>
      )}
      {flash && <p className={`notice ${flash.type === 'success' ? 'success' : 'error'}`} role="status">{flash.text}</p>}

      <div className="toolbar">
        <input type="search" aria-label="Search livestock" placeholder="Search animal ID, batch code, name or breed"
               value={filters.search} onChange={changeFilter('search')} />
        <select aria-label="Filter by species" value={filters.species} onChange={changeFilter('species')}>
          <option value="">All species</option>
          {Object.entries(SPECIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select aria-label="Filter by health status" value={filters.status} onChange={changeFilter('status')}>
          <option value="">All statuses</option>
          {Object.entries(STATUSES).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
        </select>
        {isAdmin && (
          <select aria-label="Filter by farm" value={filters.farm_id} onChange={changeFilter('farm_id')}>
            <option value="">All farms</option>
            {farms.map((f) => <option key={f.farm_id} value={f.farm_id}>{f.farm_name}</option>)}
          </select>
        )}
      </div>

      {loadError && <p className="notice error" role="alert">{loadError}</p>}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID / Batch</th><th>Species</th><th>Breed</th><th>Age</th><th>Gender</th><th>Weight</th><th>Status</th>
              {isAdmin && <th>Farm</th>}<th>Location</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.livestock_id}>
                <td>
                  <Link to={`/livestock/${a.livestock_id}`}>{a.tag_code}</Link>
                  {a.name && <span className="sub">{a.name}</span>}
                </td>
                <td>{SPECIES[a.species]}{a.species === 'CHICKEN' && <span className="sub">{a.quantity} birds</span>}</td>
                <td>{a.breed}</td>
                <td>{formatAge(a.birth_date)}</td>
                <td>{a.gender ? (a.gender === 'MALE' ? 'Male' : 'Female') : '-'}</td>
                <td>{formatWeight(a.latest_weight_kg)}</td>
                <td><StatusBadge status={a.health_status} /></td>
                {isAdmin && <td>{a.farm_name}</td>}
                <td>{a.location_name ?? '-'}</td>
                <td className="actions">
                  <button type="button" className="secondary small" aria-label={`Edit ${a.tag_code}`} onClick={() => setEditing(a)}>Edit</button>
                  <button type="button" className="danger small" aria-label={`Delete ${a.tag_code}`} onClick={() => setDeleting(a)}>Delete</button>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && !loadError && (
              <tr><td colSpan={columns} className="empty">No livestock records found.</td></tr>
            )}
          </tbody>
        </table>
        {loading && <p className="muted table-loading">Loading...</p>}
      </div>

      <Pagination page={result?.current_page ?? 1} lastPage={result?.last_page ?? 1} total={result?.total ?? 0} onPage={setPage} />

      {adding && (
        <LivestockFormModal
          onClose={() => setAdding(false)}
          onSaved={(saved, text) => { setAdding(false); setFlash({ type: 'success', text: `${text} (${saved.tag_code})` }); reload() }}
        />
      )}
      {editing && (
        <LivestockFormModal
          animal={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved, text) => { setEditing(null); setFlash({ type: 'success', text }); reload() }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete livestock record?"
          message={`${deleting.tag_code}${deleting.name ? ` (${deleting.name})` : ''} will be removed from your lists. This cannot be undone from the screen.`}
          confirmLabel="Yes, delete"
          danger
          busy={busy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </>
  )
}
