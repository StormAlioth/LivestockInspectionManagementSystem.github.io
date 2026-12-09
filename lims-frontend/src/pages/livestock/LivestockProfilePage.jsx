import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ConfirmDialog from '../../components/ConfirmDialog'
import Field from '../../components/Field'
import StatusBadge from '../../components/StatusBadge'
import WeightChart from '../../components/WeightChart'
import { describeError } from '../../api/client'
import { addWeight, deleteLivestock, getLivestock, getWeights } from '../../api/livestock'
import { getInspectionHistory } from '../../api/health'
import { listAnimalCases } from '../../api/disease'
import { getAnimalVaccinations } from '../../api/vaccination'
import { useAuth } from '../../auth/AuthContext'
import QrTagModal from '../../components/QrTagModal'
import { formatDateTime } from '../../utils/format'
import { SPECIES, formatAge, formatDate, formatWeight, todayISO } from '../../utils/livestock'
import { CaseStatusBadge, SeverityBadge } from '../../components/CaseBadges'
import DiseaseFormModal from '../health/DiseaseFormModal'
import RecordInspectionModal from '../health/RecordInspectionModal'
import RecordVaccinationModal from '../health/RecordVaccinationModal'
import LivestockFormModal from './LivestockFormModal'

/** Livestock Profile & Weight Tracking (sketch 5.6, LIMS_02_05). */
export default function LivestockProfilePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [animal, setAnimal] = useState(null)
  const [weights, setWeights] = useState([])
  const [inspections, setInspections] = useState([])
  const [inspecting, setInspecting] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const [vaccinations, setVaccinations] = useState([])
  const [diseaseCases, setDiseaseCases] = useState([])
  const [reportingCase, setReportingCase] = useState(false)
  const [recordingVacc, setRecordingVacc] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [flash, setFlash] = useState('')
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      // The history is secondary: if it fails the profile should still open.
      const [a, w, h, v, dc] = await Promise.all([getLivestock(id), getWeights(id), getInspectionHistory(id).catch(() => []), getAnimalVaccinations(id).catch(() => []), listAnimalCases(id).catch(() => [])])
      setAnimal(a)
      setWeights(w)
      setInspections(h)
      setVaccinations(v)
      setDiseaseCases(dc)
      setNotFound(false)
      setLoadError('')
    } catch (err) {
      if (err?.response?.status === 404) setNotFound(true)
      else setLoadError(describeError(err).message)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  async function confirmDelete() {
    setBusy(true)
    try {
      await deleteLivestock(id)
      navigate('/livestock', { replace: true })
    } catch (err) {
      setLoadError(describeError(err).message)
      setDeleting(false)
      setBusy(false)
    }
  }

  if (loading) return <p className="muted">Loading...</p>
  if (notFound) {
    return (
      <>
        <h1>Livestock record not found</h1>
        <p className="muted">It may have been deleted, or it is not part of your farm.</p>
        <p><Link to="/livestock">Back to livestock records</Link></p>
      </>
    )
  }
  if (loadError && !animal) return <p className="notice error" role="alert">{loadError}</p>

  const isChicken = animal.species === 'CHICKEN'
  const newestFirst = [...weights].reverse()

  return (
    <>
      <p><Link to="/livestock">&larr; Back to livestock records</Link></p>

      <div className="page-head">
        <div>
          <h1>{animal.tag_code}{animal.name ? ` - ${animal.name}` : ''}</h1>
          <p className="muted">{SPECIES[animal.species]}{isChicken ? ` batch of ${animal.quantity} birds` : ''} &middot; {animal.breed}</p>
        </div>
        <div className="head-actions">
          <button type="button" className="secondary" onClick={() => setShowQr(true)}>QR tag</button>
          <button type="button" className="secondary" onClick={() => setInspecting(true)}>Record inspection</button>
          <button type="button" className="secondary" onClick={() => setRecordingVacc(true)}>Record vaccination</button>
          <button type="button" className="secondary" onClick={() => setReportingCase(true)}>Report disease case</button>
          <button type="button" className="secondary" onClick={() => setEditing(true)}>Edit</button>
          <button type="button" className="danger" onClick={() => setDeleting(true)}>Delete</button>
        </div>
      </div>

      {flash && <p className="notice success" role="status">{flash}</p>}
      {loadError && <p className="notice error" role="alert">{loadError}</p>}

      <section className="card">
        <h2>Profile</h2>
        <dl className="profile-grid">
          <div><dt>Health status</dt><dd><StatusBadge status={animal.health_status} /></dd></div>
          <div><dt>Age</dt><dd>{formatAge(animal.birth_date)}{animal.birth_date_is_estimated ? ' (estimated)' : ''}</dd></div>
          <div><dt>Gender</dt><dd>{animal.gender ? (animal.gender === 'MALE' ? 'Male' : 'Female') : 'Not applicable'}</dd></div>
          <div>
            <dt>{isChicken ? 'Average weight per bird' : 'Latest weight'}</dt>
            <dd>{formatWeight(animal.latest_weight_kg)}{animal.latest_weight_date && <span className="sub">on {formatDate(animal.latest_weight_date)}</span>}</dd>
          </div>
          <div><dt>Location</dt><dd>{animal.location_name ?? 'Not set'}</dd></div>
          <div><dt>Acquired</dt><dd>{formatDate(animal.acquisition_date)}</dd></div>
          {user.role === 'ADMIN' && <div><dt>Farm</dt><dd>{animal.farm_name}</dd></div>}
          <div><dt>Registered by</dt><dd>{animal.created_by_name ?? '-'}</dd></div>
        </dl>
      </section>

      <section className="card">
        <h2>Weight progression</h2>
        <WeightChart records={weights} />
      </section>

      <section className="card">
        <h2>Add a weight record</h2>
        <AddWeightForm livestockId={id} isChicken={isChicken} birthDate={animal.birth_date} onAdded={async () => { setFlash('Weight record added.'); await load() }} />
      </section>

      <section className="card">
        <h2>Weight history</h2>
        <div className="table-wrap flat">
          <table className="data-table">
            <thead><tr><th>Date</th><th>Weight</th><th>Recorded by</th><th>Notes</th></tr></thead>
            <tbody>
              {newestFirst.map((w) => (
                <tr key={w.weight_id}>
                  <td>{formatDate(w.measured_on)}</td>
                  <td>{formatWeight(w.weight_kg)}</td>
                  <td>{w.recorded_by}</td>
                  <td className="wrap">{w.notes ?? ''}</td>
                </tr>
              ))}
              {newestFirst.length === 0 && <tr><td colSpan={4} className="empty">No weight records yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Inspection history</h2>
        <div className="table-wrap flat">
          <table className="data-table">
            <thead><tr><th>Date</th><th>Status found</th><th>Method</th><th>Inspected by</th><th>Notes</th></tr></thead>
            <tbody>
              {inspections.map((i) => (
                <tr key={i.inspection_id}>
                  <td>{formatDateTime(i.inspected_at)}</td>
                  <td><StatusBadge status={i.health_status} /></td>
                  <td>{i.method === 'QR_SCAN' ? 'QR scan' : 'Manual'}</td>
                  <td>{i.inspected_by}</td>
                  <td className="wrap">{i.notes ?? ''}</td>
                </tr>
              ))}
              {inspections.length === 0 && <tr><td colSpan={5} className="empty">No inspections recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Vaccination history</h2>
        <div className="table-wrap flat">
          <table className="data-table">
            <thead><tr><th>Vaccine</th><th>Date given</th><th>Dosage</th><th>Given by</th><th>Booster due</th><th>Recorded by</th></tr></thead>
            <tbody>
              {vaccinations.map((v) => (
                <tr key={v.vaccination_id}>
                  <td>{v.vaccine_name}</td>
                  <td>{formatDate(v.administered_on)}</td>
                  <td>{v.dosage ?? '-'}</td>
                  <td>{v.administered_by ?? '-'}</td>
                  <td>{v.booster_due_date ? formatDate(v.booster_due_date) : 'No booster'}</td>
                  <td>{v.recorded_by}</td>
                </tr>
              ))}
              {vaccinations.length === 0 && <tr><td colSpan={6} className="empty">No vaccinations recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Disease history</h2>
        <div className="table-wrap flat">
          <table className="data-table">
            <thead><tr><th>Reported</th><th>Disease / symptom</th><th>Severity</th><th>Status</th><th>Treatment</th><th>Photos</th></tr></thead>
            <tbody>
              {diseaseCases.map((c) => (
                <tr key={c.case_id}>
                  <td>{formatDate(c.reported_on)}</td>
                  <td>{c.disease_name}</td>
                  <td><SeverityBadge severity={c.severity} /></td>
                  <td><CaseStatusBadge status={c.status} />{c.recovered_on && <span className="sub">on {formatDate(c.recovered_on)}</span>}</td>
                  <td className="wrap">{c.treatment_method}</td>
                  <td>{c.attachments_count}</td>
                </tr>
              ))}
              {diseaseCases.length === 0 && <tr><td colSpan={6} className="empty">No disease cases reported.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {reportingCase && (
        <DiseaseFormModal
          animal={animal}
          onClose={() => setReportingCase(false)}
          onSaved={async (text) => { setReportingCase(false); setFlash(text); await load() }}
        />
      )}
      {recordingVacc && (
        <RecordVaccinationModal
          animal={animal}
          onClose={() => setRecordingVacc(false)}
          onSaved={async (text) => { setRecordingVacc(false); setFlash(text); await load() }}
        />
      )}
      {inspecting && (
        <RecordInspectionModal
          animal={animal}
          onClose={() => setInspecting(false)}
          onSaved={async (_updated, text) => { setInspecting(false); setFlash(text); await load() }}
        />
      )}
      {showQr && <QrTagModal animal={animal} onClose={() => setShowQr(false)} />}

      {editing && (
        <LivestockFormModal
          animal={animal}
          onClose={() => setEditing(false)}
          onSaved={async (_saved, text) => { setEditing(false); setFlash(text); await load() }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete livestock record?"
          message={`${animal.tag_code}${animal.name ? ` (${animal.name})` : ''} will be removed from your lists.`}
          confirmLabel="Yes, delete"
          danger
          busy={busy}
          onCancel={() => setDeleting(false)}
          onConfirm={confirmDelete}
        />
      )}
    </>
  )
}

function AddWeightForm({ livestockId, isChicken, birthDate, onAdded }) {
  const [form, setForm] = useState({ weight_kg: '', measured_on: todayISO(), notes: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))

  async function onSubmit(event) {
    event.preventDefault()
    setErrors({})
    setFormError('')
    setBusy(true)
    try {
      await addWeight(livestockId, {
        weight_kg: form.weight_kg === '' ? null : Number(form.weight_kg),
        measured_on: form.measured_on,
        notes: form.notes.trim() || null,
      })
      setForm({ weight_kg: '', measured_on: todayISO(), notes: '' })
      await onAdded()
    } catch (err) {
      const { fields, message } = describeError(err)
      setErrors(fields)
      if (Object.keys(fields).length === 0) setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="weight-form">
      <Field label={isChicken ? 'Average weight per bird (kg)' : 'Weight (kg)'} type="number" step="0.01" min="0"
             value={form.weight_kg} onChange={set('weight_kg')} error={errors.weight_kg} required />
      <Field label="Date measured" type="date" min={birthDate} max={todayISO()} value={form.measured_on}
             onChange={set('measured_on')} error={errors.measured_on} required />
      <Field label="Notes (optional)" value={form.notes} onChange={set('notes')} error={errors.notes} />
      <div className="weight-form-submit">
        <button type="submit" className="primary inline" disabled={busy}>{busy ? 'Adding...' : 'Add weight'}</button>
      </div>
      {formError && <p className="notice error" role="alert">{formError}</p>}
    </form>
  )
}
