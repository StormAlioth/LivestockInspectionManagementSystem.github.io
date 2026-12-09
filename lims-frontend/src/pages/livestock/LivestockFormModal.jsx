import { useEffect, useState } from 'react'
import Field from '../../components/Field'
import Modal from '../../components/Modal'
import { describeError } from '../../api/client'
import { listFarms } from '../../api/admin'
import { createLivestock, listLocations, updateLivestock } from '../../api/livestock'
import { useAuth } from '../../auth/AuthContext'
import { AGE_UNITS, LOCATION_TYPES, SPECIES, ageParts, todayISO } from '../../utils/livestock'

const NEW_LOCATION = '__new__'

/** Add livestock (animal = null) or edit one (animal = the profile object). Sketch 5.5. */
export default function LivestockFormModal({ animal = null, onClose, onSaved }) {
  const { user } = useAuth()
  const editing = animal !== null
  const isAdmin = user.role === 'ADMIN'

  const initialAge = editing ? ageParts(animal.birth_date) : { value: '', unit: 'YEARS' }
  const initialLocation = editing && animal.location_id ? String(animal.location_id) : ''

  const [form, setForm] = useState({
    species: editing ? animal.species : 'COW',
    tag_code: editing ? animal.tag_code : '',
    name: editing ? animal.name ?? '' : '',
    breed: editing ? animal.breed : '',
    gender: editing ? animal.gender ?? '' : '',
    quantity: editing ? String(animal.quantity) : '',
    age_value: String(initialAge.value),
    age_unit: initialAge.unit,
    acquisition_date: editing ? animal.acquisition_date : '',
    initial_weight_kg: '',
    farm_id: '',
    location: initialLocation,
    new_location_name: '',
    new_location_type: 'BARN',
  })
  const [farms, setFarms] = useState([])
  const [locations, setLocations] = useState([])
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const isChicken = form.species === 'CHICKEN'
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))

  // Admins pick the farm when adding (a farmer's farm is implied).
  useEffect(() => {
    if (!isAdmin || editing) return undefined
    let cancelled = false
    listFarms({ per_page: 100 }).then((res) => { if (!cancelled) setFarms(res.data ?? []) }).catch(() => {})
    return () => { cancelled = true }
  }, [isAdmin, editing])

  // Locations belong to a farm: reload them when the admin changes the farm.
  const locationFarm = editing ? animal.farm_id : form.farm_id
  useEffect(() => {
    if (isAdmin && !locationFarm) return undefined
    let cancelled = false
    listLocations(isAdmin ? locationFarm : undefined)
      .then((rows) => { if (!cancelled) setLocations(rows ?? []) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [isAdmin, locationFarm])

  function locationPayload() {
    if (form.location === NEW_LOCATION) {
      return { new_location: { name: form.new_location_name.trim(), location_type: form.new_location_type } }
    }
    return { location_id: form.location ? Number(form.location) : null }
  }

  async function onSubmit(event) {
    event.preventDefault()
    setFormError('')
    setErrors({})

    const payload = {
      tag_code: form.tag_code.trim(),
      name: form.name.trim() || null,
      breed: form.breed.trim(),
      gender: form.gender || null,
      acquisition_date: form.acquisition_date,
    }
    if (isChicken) payload.quantity = form.quantity === '' ? null : Number(form.quantity)

    if (editing) {
      const ageChanged = form.age_value !== String(initialAge.value) || form.age_unit !== initialAge.unit
      if (ageChanged) { payload.age_value = Number(form.age_value); payload.age_unit = form.age_unit }
      if (form.location !== initialLocation) Object.assign(payload, locationPayload())
    } else {
      payload.species = form.species
      payload.age_value = form.age_value === '' ? null : Number(form.age_value)
      payload.age_unit = form.age_unit
      payload.initial_weight_kg = form.initial_weight_kg === '' ? null : Number(form.initial_weight_kg)
      if (form.location) Object.assign(payload, locationPayload())
      if (isAdmin) payload.farm_id = form.farm_id ? Number(form.farm_id) : null
    }

    setBusy(true)
    try {
      const saved = editing ? await updateLivestock(animal.livestock_id, payload) : await createLivestock(payload)
      onSaved(saved, editing ? 'Livestock record updated.' : 'Livestock record added.')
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
      title={editing ? 'Edit livestock' : 'Add new livestock'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="livestock-form" className="primary inline" disabled={busy}>
            {busy ? 'Saving...' : 'Save'}
          </button>
        </>
      }
    >
      <form id="livestock-form" onSubmit={onSubmit} noValidate>
        {isAdmin && !editing && (
          <Field label="Farm" as="select" value={form.farm_id} onChange={set('farm_id')} error={errors.farm_id} required>
            <option value="">Choose a farm</option>
            {farms.map((f) => <option key={f.farm_id} value={f.farm_id}>{f.farm_name}</option>)}
          </Field>
        )}

        <Field label="Species" as="select" value={form.species} onChange={set('species')} error={errors.species} disabled={editing}>
          {Object.entries(SPECIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>

        <Field label={isChicken ? 'Flock / batch code' : 'Animal ID'} value={form.tag_code} onChange={set('tag_code')}
               error={errors.tag_code} placeholder={isChicken ? 'e.g. CHK-A-03' : 'e.g. COW-011'} required />
        <Field label="Name (optional)" value={form.name} onChange={set('name')} error={errors.name} />
        <Field label="Breed" value={form.breed} onChange={set('breed')} error={errors.breed} required />

        <div className="field-row">
          <Field label="Age" type="number" min="0" value={form.age_value} onChange={set('age_value')} error={errors.age_value} required />
          <Field label="Age unit" as="select" value={form.age_unit} onChange={set('age_unit')} error={errors.age_unit}>
            {Object.entries(AGE_UNITS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Field>
        </div>

        <Field label={isChicken ? 'Gender (optional)' : 'Gender'} as="select" value={form.gender} onChange={set('gender')} error={errors.gender}>
          <option value="">{isChicken ? 'Not applicable / mixed' : 'Select gender'}</option>
          <option value="FEMALE">Female</option>
          <option value="MALE">Male</option>
        </Field>

        {isChicken && (
          <Field label="Number of birds" type="number" min="1" value={form.quantity} onChange={set('quantity')} error={errors.quantity} required />
        )}

        {!editing && (
          <Field label={isChicken ? 'Initial weight (kg, average per bird)' : 'Initial weight (kg)'} type="number" step="0.01" min="0"
                 value={form.initial_weight_kg} onChange={set('initial_weight_kg')} error={errors.initial_weight_kg} required />
        )}

        <Field label="Acquisition date" type="date" max={todayISO()} value={form.acquisition_date}
               onChange={set('acquisition_date')} error={errors.acquisition_date} required />

        <Field label="Barn / pasture / location" as="select" value={form.location} onChange={set('location')}
               error={errors.location_id} disabled={isAdmin && !editing && !form.farm_id}>
          <option value="">No location</option>
          {locations.map((l) => <option key={l.location_id} value={l.location_id}>{l.name} ({LOCATION_TYPES[l.location_type]})</option>)}
          <option value={NEW_LOCATION}>+ Add a new location...</option>
        </Field>

        {form.location === NEW_LOCATION && (
          <div className="field-row">
            <Field label="New location name" value={form.new_location_name} onChange={set('new_location_name')}
                   error={errors['new_location.name']} required />
            <Field label="Location type" as="select" value={form.new_location_type} onChange={set('new_location_type')}
                   error={errors['new_location.location_type']}>
              {Object.entries(LOCATION_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Field>
          </div>
        )}

        {formError && <p className="notice error" role="alert">{formError}</p>}
      </form>
    </Modal>
  )
}
