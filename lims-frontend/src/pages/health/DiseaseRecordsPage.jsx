import { useState } from 'react'
import { CaseStatusBadge, SeverityBadge } from '../../components/CaseBadges'
import ConfirmDialog from '../../components/ConfirmDialog'
import Pagination from '../../components/Pagination'
import SummaryCard from '../../components/SummaryCard'
import { describeError } from '../../api/client'
import { listFarms } from '../../api/admin'
import { deleteDiseaseCase, getDiseaseSummary, listDiseaseCases } from '../../api/disease'
import { useAuth } from '../../auth/AuthContext'
import { useApi } from '../../hooks/useApi'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { CASE_STATUS, SEVERITY } from '../../utils/disease'
import { SPECIES, formatDate } from '../../utils/livestock'
import DiseaseCaseModal from './DiseaseCaseModal'
import DiseaseFormModal from './DiseaseFormModal'

/** Health Management > Disease Records (sketch 5.8, LIMS_03_03). */
export default function DiseaseRecordsPage() {
  const { user } = useAuth()
  const isAdmin = user.role === 'ADMIN'
  const [farm, setFarm] = useState('')
  const [filters, setFilters] = useState({ search: '', species: '', severity: '', status: '', page: 1 })
  const [reloadKey, setReloadKey] = useState(0)
  const [flash, setFlash] = useState(null)
  const [reporting, setReporting] = useState(false)
  const [viewing, setViewing] = useState(null)       // case id
  const [editing, setEditing] = useState(null)       // case data
  const [deleting, setDeleting] = useState(null)     // case data
  const [busy, setBusy] = useState(false)

  const search = useDebouncedValue(filters.search, 300)
  const farmParams = isAdmin && farm ? { farm_id: farm } : {}
  const canReport = isAdmin || !user.awaiting_farm

  const farms = useApi(() => (isAdmin ? listFarms({ per_page: 100 }) : Promise.resolve({ data: [] })), [isAdmin])
  const summary = useApi(() => getDiseaseSummary({ species: filters.species || undefined, ...farmParams }), [filters.species, farm, reloadKey])
  const list = useApi(
    () => listDiseaseCases({ page: filters.page, search: search || undefined, species: filters.species || undefined, severity: filters.severity || undefined, status: filters.status || undefined, ...farmParams }),
    [filters.page, search, filters.species, filters.severity, filters.status, farm, reloadKey],
  )

  const change = (name) => (e) => setFilters((f) => ({ ...f, [name]: e.target.value, page: 1 }))
  const done = (text) => {
    setReporting(false); setViewing(null); setEditing(null); setDeleting(null)
    setFlash({ type: 'success', text })
    setReloadKey((k) => k + 1)
  }

  async function confirmDelete() {
    setBusy(true)
    try {
      await deleteDiseaseCase(deleting.case_id)
      done(`The disease case for ${deleting.tag_code} was deleted.`)
    } catch (err) {
      setFlash({ type: 'error', text: describeError(err).message })
      setDeleting(null)
    } finally {
      setBusy(false)
    }
  }

  const s = summary.data
  const rows = list.data?.data ?? []

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="section-title">Disease Records</h2>
          <p className="muted">Report sick animals, track treatment and recovery, and keep photos as evidence.</p>
        </div>
        {canReport && <button type="button" className="primary inline" onClick={() => setReporting(true)}>+ Report new case</button>}
      </div>

      {!isAdmin && user.awaiting_farm && (
        <p className="notice warning" role="status">An administrator has not assigned a farm to your account yet, so you cannot report cases.</p>
      )}
      {flash && <p className={`notice ${flash.type === 'success' ? 'success' : 'error'}`} role="status">{flash.text}</p>}

      <div className="summary-cards cards-3">
        <SummaryCard label="Warning" value={s?.warning} tone="warn" />
        <SummaryCard label="Under Treatment" value={s?.under_treatment} tone="bad" />
        <SummaryCard label="Recovered" value={s?.recovered} tone="ok" />
      </div>

      <div className="toolbar">
        <input type="search" aria-label="Search disease cases" placeholder="Search animal ID, name or disease" value={filters.search} onChange={change('search')} />
        <select aria-label="Filter by species" value={filters.species} onChange={change('species')}>
          <option value="">All species</option>
          {Object.entries(SPECIES).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
        <select aria-label="Filter by severity" value={filters.severity} onChange={change('severity')}>
          <option value="">All severities</option>
          {Object.entries(SEVERITY).map(([v, x]) => <option key={v} value={v}>{x.label}</option>)}
        </select>
        <select aria-label="Filter by case status" value={filters.status} onChange={change('status')}>
          <option value="">All statuses</option>
          {Object.entries(CASE_STATUS).map(([v, x]) => <option key={v} value={v}>{x.label}</option>)}
        </select>
        {isAdmin && (
          <select aria-label="Filter by farm" value={farm} onChange={(e) => { setFarm(e.target.value); setFilters((f) => ({ ...f, page: 1 })) }}>
            <option value="">All farms</option>
            {(farms.data?.data ?? []).map((f) => <option key={f.farm_id} value={f.farm_id}>{f.farm_name}</option>)}
          </select>
        )}
      </div>

      {list.error && <p className="notice error" role="alert">{list.error}</p>}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>Date</th><th>Animal</th><th>Species</th><th>Disease / symptom</th><th>Severity</th><th>Status</th><th>Photos</th>{isAdmin && <th>Farm</th>}<th>Actions</th></tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.case_id}>
                <td>{formatDate(c.reported_on)}</td>
                <td>{c.tag_code}{c.animal_name && <span className="sub">{c.animal_name}</span>}</td>
                <td>{SPECIES[c.species]}</td>
                <td className="wrap">{c.disease_name}</td>
                <td><SeverityBadge severity={c.severity} /></td>
                <td><CaseStatusBadge status={c.status} /></td>
                <td>{c.attachments_count}</td>
                {isAdmin && <td>{c.farm_name}</td>}
                <td className="actions">
                  <button type="button" className="secondary small" aria-label={`View case for ${c.tag_code}`} onClick={() => setViewing(c.case_id)}>View</button>
                  <button type="button" className="secondary small" aria-label={`Edit case for ${c.tag_code}`} onClick={() => setEditing(c)}>Edit</button>
                  <button type="button" className="danger small" aria-label={`Delete case for ${c.tag_code}`} onClick={() => setDeleting(c)}>Delete</button>
                </td>
              </tr>
            ))}
            {!list.loading && rows.length === 0 && !list.error && <tr><td colSpan={isAdmin ? 9 : 8} className="empty">No disease cases found.</td></tr>}
          </tbody>
        </table>
        {list.loading && <p className="muted table-loading">Loading...</p>}
      </div>

      <Pagination page={list.data?.current_page ?? 1} lastPage={list.data?.last_page ?? 1} total={list.data?.total ?? 0}
                  onPage={(page) => setFilters((f) => ({ ...f, page }))} />

      {reporting && <DiseaseFormModal onClose={() => setReporting(false)} onSaved={done} />}
      {viewing && !editing && !deleting && (
        <DiseaseCaseModal caseId={viewing} onClose={() => setViewing(null)} onEdit={(c) => setEditing(c)} onDelete={(c) => setDeleting(c)}
                          onChanged={(text) => { setFlash({ type: 'success', text }); setReloadKey((k) => k + 1) }} />
      )}
      {editing && <DiseaseFormModal caseData={editing} onClose={() => setEditing(null)} onSaved={done} />}
      {deleting && (
        <ConfirmDialog
          title="Delete disease case?"
          message={`The case "${deleting.disease_name}" for ${deleting.tag_code} will be deleted${deleting.attachments_count ? ` together with its ${deleting.attachments_count} photo${deleting.attachments_count === 1 ? '' : 's'}` : ''}. The animal's health status will be updated.`}
          confirmLabel="Yes, delete case"
          danger
          busy={busy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </>
  )
}
