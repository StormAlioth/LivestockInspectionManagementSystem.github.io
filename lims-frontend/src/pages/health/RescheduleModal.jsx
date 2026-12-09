import { useState } from 'react'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import { describeError } from '../../api/client'
import { rescheduleAppointment } from '../../api/vaccination'
import { formatDate, todayISO } from '../../utils/livestock'

/** Move a pending appointment to another date and time (LIMS_03_02_09). It stays pending. */
export default function RescheduleModal({ appointment, onClose, onSaved }) {
  const [date, setDate] = useState(appointment.appointment_date)
  const [time, setTime] = useState(appointment.appointment_time)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event) {
    event.preventDefault()
    setErrors({}); setFormError(''); setBusy(true)
    try {
      await rescheduleAppointment(appointment.appointment_id, { appointment_date: date, appointment_time: time })
      onSaved(`Appointment for ${appointment.tag_code} moved.`)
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
      title={`Reschedule: ${appointment.tag_code}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="reschedule-form" className="primary inline" disabled={busy}>{busy ? 'Saving...' : 'Save new time'}</button>
        </>
      }
    >
      <form id="reschedule-form" onSubmit={onSubmit} noValidate>
        <p className="muted">{appointment.vaccine_name}, currently {formatDate(appointment.appointment_date)} at {appointment.appointment_time}.</p>
        <div className="field-row">
          <Field label="New date" type="date" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} error={errors.appointment_date} required />
          <Field label="New time" type="time" value={time} onChange={(e) => setTime(e.target.value)} error={errors.appointment_time} required />
        </div>
        {formError && <p className="notice error" role="alert">{formError}</p>}
      </form>
    </Modal>
  )
}
