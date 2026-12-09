import { useState } from 'react'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import StatusBadge from '../../components/StatusBadge'
import { describeError } from '../../api/client'
import { recordInspection } from '../../api/health'
import { STATUSES } from '../../utils/livestock'

/** Record one inspection. The status chosen becomes the animal's current health status. */
export default function RecordInspectionModal({ animal, method = 'MANUAL', onClose, onSaved }) {
  const [status, setStatus] = useState(animal.health_status)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const result = await recordInspection(animal.livestock_id, { health_status: status, notes: notes.trim() || null, method })
      onSaved(result.livestock, `Inspection recorded for ${animal.tag_code}.`)
    } catch (err) {
      const { fields, message } = describeError(err)
      setError(Object.values(fields)[0] || message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={`Record inspection: ${animal.tag_code}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="inspection-form" className="primary inline" disabled={busy}>{busy ? 'Saving...' : 'Save inspection'}</button>
        </>
      }
    >
      <form id="inspection-form" onSubmit={onSubmit} noValidate>
        <p className="muted">Current status: <StatusBadge status={animal.health_status} /></p>
        <Field label="Health status found" as="select" value={status} onChange={(e) => setStatus(e.target.value)}>
          {Object.entries(STATUSES).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
        </Field>
        <Field label="Notes (optional)" as="textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        {method === 'QR_SCAN' && <p className="hint">This inspection will be marked as done by QR scan.</p>}
        {error && <p className="notice error" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}
