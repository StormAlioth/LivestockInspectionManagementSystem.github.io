import { useEffect, useState } from 'react'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import { describeError } from '../../api/client'
import { createUser, getUser, listFarms, updateUser } from '../../api/admin'
import FarmFields, { EMPTY_FARM } from './FarmFields'

const EMPTY_USER = { full_name: '', email: '', username: '', password: '', password_confirmation: '' }

/** Create a farmer (userId = null) or edit one (userId = number). */
export default function UserFormModal({ userId = null, onClose, onSaved }) {
  const editing = userId !== null
  const [loading, setLoading] = useState(editing)
  const [farms, setFarms] = useState([])
  const [form, setForm] = useState(EMPTY_USER)
  const [farmMode, setFarmMode] = useState('new')          // create only: 'new' farm or 'existing' farm
  const [farmId, setFarmId] = useState('')
  const [originalFarmId, setOriginalFarmId] = useState(null)
  const [newFarm, setNewFarm] = useState(EMPTY_FARM)
  const [changePassword, setChangePassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    listFarms({ per_page: 100 })
      .then((res) => { if (!cancelled) setFarms(res.data ?? []) })
      .catch(() => {})
    if (editing) {
      getUser(userId)
        .then((u) => {
          if (cancelled) return
          setForm({ ...EMPTY_USER, full_name: u.full_name, email: u.email, username: u.username })
          setFarmId(u.farm_id ? String(u.farm_id) : '')
          setOriginalFarmId(u.farm_id ?? null)
        })
        .catch((err) => { if (!cancelled) setFormError(describeError(err).message) })
        .finally(() => { if (!cancelled) setLoading(false) })
    }
    return () => { cancelled = true }
  }, [editing, userId])

  const setField = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))
  const setFarmField = (name, value) => setNewFarm((f) => ({ ...f, [name]: value }))

  async function onSubmit(event) {
    event.preventDefault()
    setFormError('')

    const needsPassword = !editing || changePassword
    if (needsPassword && form.password !== form.password_confirmation) {
      setErrors({ password_confirmation: 'The passwords do not match.' })
      return
    }
    if (!editing && farmMode === 'existing' && !farmId) {
      setErrors({ farm_id: 'Choose a farm.' })
      return
    }
    setErrors({})

    const payload = { full_name: form.full_name, email: form.email, username: form.username }
    if (needsPassword) {
      payload.password = form.password
      payload.password_confirmation = form.password_confirmation
    }
    if (editing) {
      if (farmId && Number(farmId) !== originalFarmId) payload.farm_id = Number(farmId)
    } else if (farmMode === 'existing') {
      payload.farm_id = Number(farmId)
    } else {
      payload.farm = newFarm
    }

    setBusy(true)
    try {
      if (editing) await updateUser(userId, payload)
      else await createUser(payload)
      onSaved(editing ? 'Account updated.' : 'Account created.')
    } catch (err) {
      const { fields, message } = describeError(err)
      setErrors(fields)
      if (Object.keys(fields).length === 0) setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  const farmSelect = (
    <Field label={editing ? 'Farm' : 'Farm'} as="select" value={farmId} onChange={(e) => setFarmId(e.target.value)}
           error={errors.farm_id}>
      <option value="">{editing && originalFarmId === null ? 'Not assigned yet - choose a farm' : 'Choose a farm'}</option>
      {farms.map((f) => <option key={f.farm_id} value={f.farm_id}>{f.farm_name} ({f.owner_name})</option>)}
    </Field>
  )

  return (
    <Modal
      title={editing ? 'Edit farmer account' : 'New farmer account'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="user-form" className="primary inline" disabled={busy || loading}>
            {busy ? 'Saving...' : editing ? 'Save changes' : 'Create account'}
          </button>
        </>
      }
    >
      {loading ? <p className="muted">Loading...</p> : (
        <form id="user-form" onSubmit={onSubmit} noValidate>
          <Field label="Full name" value={form.full_name} onChange={setField('full_name')} error={errors.full_name} required />
          <Field label="Email" type="email" value={form.email} onChange={setField('email')} error={errors.email} required />
          <Field label="Username" value={form.username} onChange={setField('username')} error={errors.username} required />

          {editing ? (
            <>
              {farmSelect}
              <label className="check">
                <input type="checkbox" checked={changePassword} onChange={(e) => setChangePassword(e.target.checked)} />
                Set a new password
              </label>
            </>
          ) : null}

          {(!editing || changePassword) && (
            <>
              <Field label={editing ? 'New password' : 'Password'} type="password" value={form.password}
                     onChange={setField('password')} error={errors.password} autoComplete="new-password" required />
              <p className="hint">At least 8 characters, with upper and lower case letters and a number.</p>
              <Field label="Confirm password" type="password" value={form.password_confirmation}
                     onChange={setField('password_confirmation')} error={errors.password_confirmation}
                     autoComplete="new-password" required />
            </>
          )}

          {!editing && (
            <fieldset className="farm-box">
              <legend>Farm</legend>
              <div className="radio-row">
                <label><input type="radio" name="farmMode" checked={farmMode === 'new'} onChange={() => setFarmMode('new')} /> Create a new farm</label>
                <label><input type="radio" name="farmMode" checked={farmMode === 'existing'} onChange={() => setFarmMode('existing')} /> Use an existing farm</label>
              </div>
              {errors.farm && farmMode === 'new' && !errors['farm.farm_name'] && <p className="field-error">Enter the farm details below.</p>}
              {farmMode === 'new'
                ? <FarmFields values={newFarm} onChange={setFarmField} errors={errors} prefix="farm." />
                : farmSelect}
            </fieldset>
          )}

          {formError && <p className="notice error" role="alert">{formError}</p>}
        </form>
      )}
    </Modal>
  )
}
