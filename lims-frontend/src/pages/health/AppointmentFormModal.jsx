import { useEffect, useState } from 'react'
import AnimalPicker from '../../components/AnimalPicker'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import { describeError } from '../../api/client'
import { listLocations } from '../../api/livestock'
import { listVaccineTypes, requestAppointment } from '../../api/vaccination'
import { useAuth } from '../../auth/AuthContext'
import { todayISO } from '../../utils/livestock'

/** "Request Vaccination Appointment" pop-up (sketch 5.8, LIMS_03_02_02 to 03_02_04). */
export default function AppointmentFormModal({ onClose, onSaved }) {
  const { user } = useAuth()
  const [animal, setAnimal] = useState(null)
  const [vaccines, setVaccines] = useState([])
  const [locations, setLocations] = useState([])
  const [form, setForm] = useState({ vaccine_type_id: '', appointment_date: '', appointment_time: '', location_id: '', contact_number: '', notes: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))

  // The vaccine list and the location list depend on which animal was chosen.
  useEffect(() => {
    setVaccines([]); setLocations([])
    setForm((f) => ({ ...f, vaccine_type_id: '', location_id: '' }))
    if (!animal) return undefined
    let cancelled = false
    listVaccineTypes(animal.species).then((rows) => { if (!cancelled) setVaccines(rows ?? []) }).catch(() => {})
    listLocations(user.role === 'ADMIN' ? animal.farm_id : undefined).then((rows) => { if (!cancelled) setLocations(rows ?? []) }).catch(() => {})
    return () => { cancelled = true }
  }, [animal, user.role])

  async function onSubmit(event) {
    event.preventDefault()
    setFormError('')
    setErrors({})
    setBusy(true)
    try {
      await requestAppointment({
        livestock_id: animal ? animal.livestock_id : null,
        vaccine_type_id: form.vaccine_type_id ? Number(form.vaccine_type_id) : null,
        appointment_date: form.appointment_date,
        appointment_time: form.appointment_time,
        location_id: form.location_id ? Number(form.location_id) : null,
        contact_number: form.contact_number.trim(),
        notes: form.notes.trim() || null,
      })
      onSaved('Appointment requested. An administrator will confirm it with the veterinary clinic.')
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
      title="Request vaccination appointment"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="appointment-form" className="primary inline" disabled={busy}>{busy ? 'Sending...' : 'Submit request'}</button>
        </>
      }
    >
      <form id="appointment-form" onSubmit={onSubmit} noValidate>
        <AnimalPicker value={animal?.livestock_id} onChange={setAnimal} error={errors.livestock_id} />

        <Field label="Vaccine type" as="select" value={form.vaccine_type_id} onChange={set('vaccine_type_id')}
               error={errors.vaccine_type_id} disabled={!animal} required>
          <option value="">{animal ? 'Choose a vaccine' : 'Choose an animal first'}</option>
          {vaccines.map((v) => <option key={v.vaccine_type_id} value={v.vaccine_type_id}>{v.name}</option>)}
        </Field>

        <div className="field-row">
          <Field label="Date" type="date" min={todayISO()} value={form.appointment_date} onChange={set('appointment_date')} error={errors.appointment_date} required />
          <Field label="Time" type="time" value={form.appointment_time} onChange={set('appointment_time')} error={errors.appointment_time} required />
        </div>

        <Field label="Farm location" as="select" value={form.location_id} onChange={set('location_id')} error={errors.location_id} disabled={!animal}>
          <option value="">Not specified</option>
          {locations.map((l) => <option key={l.location_id} value={l.location_id}>{l.name}</option>)}
        </Field>

        <Field label="Contact number" type="tel" value={form.contact_number} onChange={set('contact_number')} error={errors.contact_number} required />
        <Field label="Notes (optional)" as="textarea" rows={3} value={form.notes} onChange={set('notes')} error={errors.notes} />

        {formError && <p className="notice error" role="alert">{formError}</p>}
      </form>
    </Modal>
  )
}
