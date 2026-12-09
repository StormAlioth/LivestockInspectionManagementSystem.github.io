import { useEffect, useState } from 'react'
import Pagination from '../../components/Pagination'
import { describeError } from '../../api/client'
import { listFarms } from '../../api/admin'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { formatDateTime, maskId } from '../../utils/format'
import FarmFormModal from './FarmFormModal'

/** Farm details. Admin only: farmers never see this page or this data. */
export default function FarmsPage() {
  const [searchText, setSearchText] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [flash, setFlash] = useState('')
  const [formFor, setFormFor] = useState(undefined)   // undefined = closed, null = new farm, number = edit that farm id

  const search = useDebouncedValue(searchText, 300)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listFarms({ page, search: search || undefined })
      .then((data) => { if (!cancelled) { setResult(data); setLoadError('') } })
      .catch((err) => { if (!cancelled) setLoadError(describeError(err).message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [page, search, reloadKey])

  const rows = result?.data ?? []

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Farm Management</h1>
          <p className="muted">Farm and owner details. Only administrators can see and edit these.</p>
        </div>
        <button type="button" className="primary inline" onClick={() => setFormFor(null)}>+ New farm</button>
      </div>

      {flash && <p className="notice success" role="status">{flash}</p>}

      <div className="toolbar">
        <input type="search" aria-label="Search farms" placeholder="Search farm, owner or address"
               value={searchText} onChange={(e) => { setSearchText(e.target.value); setPage(1) }} />
      </div>

      {loadError && <p className="notice error" role="alert">{loadError}</p>}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>Farm</th><th>Owner</th><th>Contact</th><th>Address</th><th>Farmers</th><th>Animals</th><th>Last updated</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.farm_id}>
                <td>{f.farm_name}</td>
                <td>{f.owner_name}<span className="sub">ID {maskId(f.owner_id_number)}</span></td>
                <td>{f.owner_contact_number}</td>
                <td className="wrap">{f.address}</td>
                <td>{f.farmers_count}</td>
                <td>{f.livestock_count}</td>
                <td>{formatDateTime(f.updated_at)}</td>
                <td className="actions">
                  <button type="button" className="secondary small" aria-label={`Edit ${f.farm_name}`} onClick={() => setFormFor(f.farm_id)}>Edit</button>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && !loadError && (
              <tr><td colSpan={8} className="empty">No farms found.</td></tr>
            )}
          </tbody>
        </table>
        {loading && <p className="muted table-loading">Loading...</p>}
      </div>

      <Pagination page={result?.current_page ?? 1} lastPage={result?.last_page ?? 1} total={result?.total ?? 0} onPage={setPage} />

      {formFor !== undefined && (
        <FarmFormModal
          farmId={formFor}
          onClose={() => setFormFor(undefined)}
          onSaved={(text) => { setFormFor(undefined); setFlash(text); setReloadKey((k) => k + 1) }}
        />
      )}
    </>
  )
}
