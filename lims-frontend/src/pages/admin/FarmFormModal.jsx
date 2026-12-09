import { useEffect, useState } from 'react'
import Modal from '../../components/Modal'
import { describeError } from '../../api/client'
import { createFarm, getFarm, updateFarm } from '../../api/admin'
import { formatDateTime } from '../../utils/format'
import FarmFields, { EMPTY_FARM } from './FarmFields'

/** Create (farmId = null) or edit a farm. Shows who recorded it, who last edited it, and when. */
export default function FarmFormModal({ farmId = null, onClose, onSaved }) {
  const editing = farmId !== null
  const [loading, setLoading] = useState(editing)
  const [values, setValues] = useState(EMPTY_FARM)
  const [info, setInfo] = useState(null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!editing) return undefined
    let cancelled = false
    getFarm(farmId)
      .then((farm) => {
        if (cancelled) return
        setValues({
          farm_name: farm.farm_name, address: farm.address, owner_name: farm.owner_name,
          owner_contact_number: farm.owner_contact_number, owner_id_number: farm.owner_id_number,
        })
        setInfo(farm)
      })
      .catch((err) => { if (!cancelled) setFormError(describeError(err).message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [editing, farmId])

  async function onSubmit(event) {
    event.preventDefault()
    setFormError('')
    setErrors({})
    setBusy(true)
    try {
      if (editing) await updateFarm(farmId, values)
      else await createFarm(values)
      onSaved(editing ? 'Farm details updated.' : 'Farm recorded.')
    } catch (err) {
      const { fields, message } = describeError(err)
      setErrors(fields)
      if (Object.keys(fields).length === 0) setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={editing ? 'Edit farm details' : 'New farm'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="farm-form" className="primary inline" disabled={busy || loading}>
            {busy ? 'Saving...' : editing ? 'Save changes' : 'Record farm'}
          </button>
        </>
      }
    >
      {loading ? <p className="muted">Loading...</p> : (
        <form id="farm-form" onSubmit={onSubmit} noValidate>
          <FarmFields values={values} onChange={(name, value) => setValues((v) => ({ ...v, [name]: value }))} errors={errors} />
          {formError && <p className="notice error" role="alert">{formError}</p>}

          {info && (
            <dl className="meta">
              <dt>Recorded</dt>
              <dd>{formatDateTime(info.created_at)} by {info.created_by_name ?? 'unknown'}</dd>
              <dt>Last updated</dt>
              <dd>{info.updated_by ? `${formatDateTime(info.updated_at)} by ${info.updated_by_name ?? 'unknown'}` : 'Not edited since it was recorded'}</dd>
              <dt>Farmer accounts</dt>
              <dd>{info.farmers?.length ? info.farmers.map((f) => f.full_name).join(', ') : 'None yet'}</dd>
            </dl>
          )}
        </form>
      )}
    </Modal>
  )
}
