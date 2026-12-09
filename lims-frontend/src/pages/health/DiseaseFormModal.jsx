import { useState } from 'react'
import AnimalPicker from '../../components/AnimalPicker'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import PhotoPicker from '../../components/PhotoPicker'
import { describeError } from '../../api/client'
import { reportDiseaseCase, updateDiseaseCase } from '../../api/disease'
import { CASE_STATUS, SEVERITY } from '../../utils/disease'
import { SPECIES, formatAge, todayISO } from '../../utils/livestock'

/**
 * "Report New Disease Case" (sketch 5.8, LIMS_03_03_03 to 03_03_08) and the edit form.
 *  - report: pass `animal` to fix the animal (profile page) or nothing to pick one
 *  - edit:   pass `caseData`
 * Species and Age are shown from the animal's own record, not typed.
 */
export default function DiseaseFormModal({ animal: fixedAnimal = null, caseData = null, onClose, onSaved }) {
  const editing = caseData !== null
  const [animal, setAnimal] = useState(fixedAnimal)
  const [form, setForm] = useState({
    disease_name: caseData?.disease_name ?? '',
    reported_on: caseData?.reported_on ?? todayISO(),
    severity: caseData?.severity ?? '',
    treatment_method: caseData?.treatment_method ?? '',
    status: caseData?.status ?? 'WARNING',
    recovered_on: caseData?.recovered_on ?? '',
    notes: caseData?.notes ?? '',
  })
  const [photos, setPhotos] = useState([])
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))

  const shown = editing ? { species: caseData.species, birth_date: caseData.birth_date, tag_code: caseData.tag_code } : animal
  const photoError = Object.entries(errors).find(([key]) => key.startsWith('attachments'))?.[1]

  async function onSubmit(event) {
    event.preventDefault()
    setErrors({}); setFormError(''); setBusy(true)
    const recoveredOn = form.status === 'RECOVERED' && form.recovered_on ? form.recovered_on : null
    try {
      if (editing) {
        await updateDiseaseCase(caseData.case_id, { ...form, recovered_on: recoveredOn, notes: form.notes.trim() || null })
      } else {
        const data = new FormData()
        data.append('livestock_id', animal ? animal.livestock_id : '')
        for (const key of ['disease_name', 'reported_on', 'severity', 'treatment_method', 'status']) data.append(key, form[key])
        if (recoveredOn) data.append('recovered_on', recoveredOn)
        if (form.notes.trim()) data.append('notes', form.notes.trim())
        photos.forEach((file) => data.append('attachments[]', file))
        await reportDiseaseCase(data)
      }
      onSaved(editing ? 'Disease case updated.' : 'Disease case reported.')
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
      title={editing ? `Edit disease case: ${caseData.tag_code}` : 'Report new disease case'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="disease-form" className="primary inline" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save changes' : 'Save report'}</button>
        </>
      }
    >
      <form id="disease-form" onSubmit={onSubmit} noValidate>
        {editing || fixedAnimal
          ? <p className="muted">Animal: <strong>{shown.tag_code}</strong></p>
          : <AnimalPicker value={animal?.livestock_id} onChange={setAnimal} error={errors.livestock_id} />}

        <div className="field-row">
          <Field label="Species" value={shown ? SPECIES[shown.species] : ''} readOnly placeholder="Filled in from the animal" />
          <Field label="Age" value={shown?.birth_date ? formatAge(shown.birth_date) : ''} readOnly placeholder="Filled in from the animal" />
        </div>

        <Field label="Disease / symptom" value={form.disease_name} onChange={set('disease_name')} error={errors.disease_name} required />

        <div className="field-row">
          <Field label="Date" type="date" max={todayISO()} value={form.reported_on} onChange={set('reported_on')} error={errors.reported_on} required />
          <Field label="Severity" as="select" value={form.severity} onChange={set('severity')} error={errors.severity} required>
            <option value="">Choose severity</option>
            {Object.entries(SEVERITY).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
          </Field>
        </div>

        <Field label="Treatment method" as="textarea" rows={3} value={form.treatment_method} onChange={set('treatment_method')} error={errors.treatment_method} required />

        <div className="field-row">
          <Field label="Current status" as="select" value={form.status} onChange={set('status')} error={errors.status} required>
            {Object.entries(CASE_STATUS).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
          </Field>
          {form.status === 'RECOVERED' && (
            <Field label="Recovered on" type="date" max={todayISO()} value={form.recovered_on} onChange={set('recovered_on')} error={errors.recovered_on} />
          )}
        </div>

        <Field label="Notes (optional)" as="textarea" rows={2} value={form.notes} onChange={set('notes')} error={errors.notes} />

        {!editing && <PhotoPicker files={photos} onChange={setPhotos} serverError={photoError} />}

        {formError && <p className="notice error" role="alert">{formError}</p>}
      </form>
    </Modal>
  )
}
