import { useCallback, useEffect, useState } from 'react'
import ConfirmDialog from '../../components/ConfirmDialog'
import Pagination from '../../components/Pagination'
import { describeError } from '../../api/client'
import { activateUser, deactivateUser, listUsers } from '../../api/admin'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { formatDateTime } from '../../utils/format'
import UserFormModal from './UserFormModal'

/** User & Account Management (sketch 5.10, LIMS_01_04). */
export default function UsersPage() {
  const [filters, setFilters] = useState({ search: '', role: '', status: '', farm: '' })
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [flash, setFlash] = useState(null)             // { type: 'success' | 'error', text }
  const [formFor, setFormFor] = useState(undefined)    // undefined = closed, null = create, number = edit that user id
  const [confirming, setConfirming] = useState(null)   // the user about to be deactivated
  const [busy, setBusy] = useState(false)

  const search = useDebouncedValue(filters.search, 300)
  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listUsers({
      page,
      search: search || undefined,
      role: filters.role || undefined,
      status: filters.status || undefined,
      farm: filters.farm || undefined,
    })
      .then((data) => { if (!cancelled) { setResult(data); setLoadError('') } })
      .catch((err) => { if (!cancelled) setLoadError(describeError(err).message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [page, search, filters.role, filters.status, filters.farm, reloadKey])

  const changeFilter = (name) => (e) => {
    setFilters((f) => ({ ...f, [name]: e.target.value }))
    setPage(1)
  }

  async function runAction(action, successText) {
    setBusy(true)
    try {
      await action()
      setFlash({ type: 'success', text: successText })
      reload()
    } catch (err) {
      setFlash({ type: 'error', text: describeError(err).message })
    } finally {
      setBusy(false)
      setConfirming(null)
    }
  }

  const rows = result?.data ?? []

  return (
    <>
      <div className="page-head">
        <div>
          <h1>User &amp; Account Management</h1>
          <p className="muted">Create farmer accounts, assign farms and deactivate accounts.</p>
        </div>
        <button type="button" className="primary inline" onClick={() => setFormFor(null)}>+ New user</button>
      </div>

      {flash && <p className={`notice ${flash.type === 'success' ? 'success' : 'error'}`} role="status">{flash.text}</p>}

      <div className="toolbar">
        <input type="search" aria-label="Search users" placeholder="Search name, email, username or farm"
               value={filters.search} onChange={changeFilter('search')} />
        <select aria-label="Filter by role" value={filters.role} onChange={changeFilter('role')}>
          <option value="">All roles</option>
          <option value="FARMER">Farmers</option>
          <option value="ADMIN">Administrators</option>
        </select>
        <select aria-label="Filter by status" value={filters.status} onChange={changeFilter('status')}>
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
        <select aria-label="Filter by farm" value={filters.farm} onChange={changeFilter('farm')}>
          <option value="">All farms</option>
          <option value="none">Waiting for a farm</option>
        </select>
      </div>

      {loadError && <p className="notice error" role="alert">{loadError}</p>}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th><th>Farm</th><th>Status</th><th>Last login</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.user_id} className={u.account_status === 'INACTIVE' ? 'row-inactive' : undefined}>
                <td>{u.user_id}</td>
                <td>{u.full_name}<span className="sub">@{u.username}</span></td>
                <td>{u.email}</td>
                <td><span className={`role role-${u.role.toLowerCase()}`}>{u.role}</span></td>
                <td>
                  {u.role === 'ADMIN' ? <span className="muted">-</span>
                    : u.farm_name ? u.farm_name
                    : <span className="chip warning">Not assigned</span>}
                </td>
                <td><span className={`chip ${u.account_status === 'ACTIVE' ? 'ok' : 'off'}`}>{u.account_status === 'ACTIVE' ? 'Active' : 'Inactive'}</span></td>
                <td>{formatDateTime(u.last_login_at)}</td>
                <td className="actions">
                  {u.role === 'FARMER' ? (
                    <>
                      <button type="button" className="secondary small" aria-label={`Edit ${u.full_name}`} onClick={() => setFormFor(u.user_id)}>Edit</button>
                      {u.account_status === 'ACTIVE'
                        ? <button type="button" className="danger small" aria-label={`Deactivate ${u.full_name}`} onClick={() => setConfirming(u)}>Deactivate</button>
                        : <button type="button" className="secondary small" aria-label={`Activate ${u.full_name}`}
                                  onClick={() => runAction(() => activateUser(u.user_id), `${u.full_name} can sign in again.`)}>Activate</button>}
                    </>
                  ) : <span className="muted">-</span>}
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && !loadError && (
              <tr><td colSpan={8} className="empty">No users match your search.</td></tr>
            )}
          </tbody>
        </table>
        {loading && <p className="muted table-loading">Loading...</p>}
      </div>

      <Pagination page={result?.current_page ?? 1} lastPage={result?.last_page ?? 1} total={result?.total ?? 0} onPage={setPage} />

      {formFor !== undefined && (
        <UserFormModal
          userId={formFor}
          onClose={() => setFormFor(undefined)}
          onSaved={(text) => { setFormFor(undefined); setFlash({ type: 'success', text }); reload() }}
        />
      )}

      {confirming && (
        <ConfirmDialog
          title="Deactivate account?"
          message={`${confirming.full_name} will no longer be able to sign in. Their records are kept, and you can activate the account again later.`}
          confirmLabel="Yes, deactivate"
          danger
          busy={busy}
          onCancel={() => setConfirming(null)}
          onConfirm={() => runAction(() => deactivateUser(confirming.user_id), `${confirming.full_name} has been deactivated.`)}
        />
      )}
    </>
  )
}
