import { useState } from 'react'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import { describeError } from '../../api/client'
import { approveAppointment, rejectAppointment } from '../../api/vaccination'
import { formatDate } from '../../utils/livestock'

/** Admin decision (LIMS_03_02_08). Approving records which veterinary clinic confirmed; rejecting records why. */
export default function DecisionModal({ appointment, decision, onClose, onSaved }) {
  const approving = decision === 'approve'
  const [clinic, setClinic] = useState(appointment.vet_clinic_name ?? '')
  const [remarks, setRemarks] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event) {
    event.preventDefault()
    setErrors({}); setFormError(''); setBusy(true)
    try {
      const payload = { vet_clinic_name: clinic.trim() || null, review_remarks: remarks.trim() || null }
      if (approving) await approveAppointment(appointment.appointment_id, payload)
      else await rejectAppointment(appointment.appointment_id, payload)
      onSaved(`Appointment for ${appointment.tag_code} ${approving ? 'approved' : 'rejected'}.`)
    } catch (err) {
      const { fields, message } = describeError(err)
      setErrors(fields)
      if (!Object.keys(fields).length || fields.status) setFormError(fields.status || message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={`${approving ? 'Approve' : 'Reject'} request: ${appointment.tag_code}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="decision-form" className={approving ? 'primary inline' : 'danger'} disabled={busy}>
            {busy ? 'Saving...' : approving ? 'Approve request' : 'Reject request'}
          </button>
        </>
      }
    >
      <form id="decision-form" onSubmit={onSubmit} noValidate>
        <p className="muted">
          {appointment.vaccine_name} on {formatDate(appointment.appointment_date)} at {appointment.appointment_time},
          requested by {appointment.requested_by_name} ({appointment.contact_number}).
        </p>
        {approving && <p className="hint">Contact the veterinary clinic first, then record the clinic that confirmed this slot.</p>}
        <Field label={approving ? 'Veterinary clinic' : 'Veterinary clinic (optional)'} value={clinic} onChange={(e) => setClinic(e.target.value)}
               error={errors.vet_clinic_name} required={approving} />
        <Field label={approving ? 'Remarks (optional)' : 'Reason'} as="textarea" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)}
               error={errors.review_remarks} required={!approving} />
        {formError && <p className="notice error" role="alert">{formError}</p>}
      </form>
    </Modal>
  )
}
