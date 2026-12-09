import { useEffect, useRef, useState } from 'react'
import AnimalPicker from '../../components/AnimalPicker'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import { describeError } from '../../api/client'
import { listVaccineTypes, recordVaccination } from '../../api/vaccination'
import { todayISO } from '../../utils/livestock'

function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d + days)
  return todayISO(date)
}

/**
 * Record a vaccination that was given.
 *  - with `appointment`: completes that approved appointment (admin); animal and vaccine are fixed
 *  - with `animal` only: a past vaccination on a known animal (profile page)
 *  - with neither: pick the animal first
 * The booster date is suggested from the vaccine's interval and can be changed or switched off.
 */
export default function RecordVaccinationModal({ animal: fixedAnimal = null, appointment = null, onClose, onSaved }) {
  const [animal, setAnimal] = useState(fixedAnimal)
  const [vaccines, setVaccines] = useState([])
  const [form, setForm] = useState({
    vaccine_type_id: appointment ? String(appointment.vaccine_type_id) : '',
    administered_on: appointment && appointment.appointment_date <= todayISO() ? appointment.appointment_date : todayISO(),
    dosage: '', administered_by: appointment?.vet_clinic_name ?? '', booster_due_date: '', notes: '',
  })
  const [noBooster, setNoBooster] = useState(false)
  const boosterEdited = useRef(false)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))

  useEffect(() => {
    if (!animal) return undefined
    let cancelled = false
    listVaccineTypes(animal.species).then((rows) => { if (!cancelled) setVaccines(rows ?? []) }).catch(() => {})
    return () => { cancelled = true }
  }, [animal])

  // Suggest the booster date from the vaccine's interval until the user types their own.
  const vaccine = vaccines.find((v) => String(v.vaccine_type_id) === form.vaccine_type_id)
  useEffect(() => {
    if (boosterEdited.current) return
    setForm((f) => ({ ...f, booster_due_date: vaccine?.booster_interval_days && f.administered_on ? addDays(f.administered_on, vaccine.booster_interval_days) : '' }))
  }, [vaccine, form.administered_on])

  async function onSubmit(event) {
    event.preventDefault()
    setErrors({}); setFormError(''); setBusy(true)
    try {
      const payload = {
        vaccine_type_id: form.vaccine_type_id ? Number(form.vaccine_type_id) : null,
        administered_on: form.administered_on,
        dosage: form.dosage.trim() || null,
        administered_by: form.administered_by.trim() || null,
        booster_due_date: noBooster ? null : form.booster_due_date || null,
        notes: form.notes.trim() || null,
      }
      if (appointment) payload.appointment_id = appointment.appointment_id
      await recordVaccination(animal.livestock_id, payload)
      onSaved(appointment ? `Vaccination recorded and the appointment for ${animal.tag_code} completed.` : `Vaccination recorded for ${animal.tag_code}.`)
    } catch (err) {
      const { fields, message } = describeError(err)
      setErrors(fields)
      if (!Object.keys(fields).length) setFormError(message)
      else if (fields.appointment_id) setFormError(fields.appointment_id)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={appointment ? `Complete appointment: ${appointment.tag_code}` : 'Record vaccination'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="vaccination-form" className="primary inline" disabled={busy || !animal}>{busy ? 'Saving...' : 'Save vaccination'}</button>
        </>
      }
    >
      <form id="vaccination-form" onSubmit={onSubmit} noValidate>
        {fixedAnimal
          ? <p className="muted">Animal: <strong>{fixedAnimal.tag_code}</strong>{fixedAnimal.name ? ` (${fixedAnimal.name})` : ''}</p>
          : <AnimalPicker value={animal?.livestock_id} onChange={setAnimal} />}

        <Field label="Vaccine type" as="select" value={form.vaccine_type_id} onChange={set('vaccine_type_id')}
               error={errors.vaccine_type_id} disabled={!animal || Boolean(appointment)} required>
          <option value="">{animal ? 'Choose a vaccine' : 'Choose an animal first'}</option>
          {vaccines.map((v) => <option key={v.vaccine_type_id} value={v.vaccine_type_id}>{v.name}</option>)}
        </Field>

        <Field label="Date given" type="date" max={todayISO()} value={form.administered_on} onChange={set('administered_on')} error={errors.administered_on} required />
        <div className="field-row">
          <Field label="Dosage" value={form.dosage} onChange={set('dosage')} error={errors.dosage} placeholder="e.g. 2 ml" />
          <Field label="Given by (vet or staff)" value={form.administered_by} onChange={set('administered_by')} error={errors.administered_by} />
        </div>

        <Field label="Booster due date" type="date" value={noBooster ? '' : form.booster_due_date} disabled={noBooster}
               onChange={(e) => { boosterEdited.current = true; set('booster_due_date')(e) }} error={errors.booster_due_date} />
        <label className="check">
          <input type="checkbox" checked={noBooster} onChange={(e) => setNoBooster(e.target.checked)} />
          No booster needed
        </label>

        <Field label="Notes (optional)" as="textarea" rows={2} value={form.notes} onChange={set('notes')} error={errors.notes} />
        {formError && <p className="notice error" role="alert">{formError}</p>}
      </form>
    </Modal>
  )
}
