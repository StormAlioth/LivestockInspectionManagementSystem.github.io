import { useCallback, useEffect, useState } from 'react'
import AttachmentImage from '../../components/AttachmentImage'
import { CaseStatusBadge, SeverityBadge } from '../../components/CaseBadges'
import Modal from '../../components/Modal'
import PhotoPicker from '../../components/PhotoPicker'
import { describeError } from '../../api/client'
import { addCasePhotos, deleteCasePhoto, getDiseaseCase, updateDiseaseCase } from '../../api/disease'
import { CASE_STATUS } from '../../utils/disease'
import { SPECIES, formatAge, formatDate } from '../../utils/livestock'
import { formatDateTime } from '../../utils/format'

/** A case in full: details, photos (add / remove) and a quick way to move it to the next status (LIMS_03_03_09). */
export default function DiseaseCaseModal({ caseId, onClose, onEdit, onDelete, onChanged }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [newStatus, setNewStatus] = useState('')
  const [newPhotos, setNewPhotos] = useState([])
  const [photoError, setPhotoError] = useState('')
  const [confirmPhoto, setConfirmPhoto] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const c = await getDiseaseCase(caseId)
      setData(c)
      setNewStatus(c.status)
    } catch (err) {
      setError(describeError(err).message)
    }
  }, [caseId])

  useEffect(() => { load() }, [load])

  async function saveStatus() {
    setBusy(true); setError('')
    try {
      await updateDiseaseCase(caseId, {
        disease_name: data.disease_name, reported_on: data.reported_on, severity: data.severity,
        treatment_method: data.treatment_method, notes: data.notes, status: newStatus,
      })
      await load()
      onChanged(`Case for ${data.tag_code} is now ${CASE_STATUS[newStatus].label.toLowerCase()}.`)
    } catch (err) {
      const { fields, message } = describeError(err)
      setError(Object.values(fields)[0] || message)
    } finally {
      setBusy(false)
    }
  }

  async function uploadPhotos() {
    if (!newPhotos.length) return
    setBusy(true); setPhotoError('')
    try {
      const form = new FormData()
      newPhotos.forEach((file) => form.append('attachments[]', file))
      await addCasePhotos(caseId, form)
      setNewPhotos([])
      await load()
      onChanged('Photos added.')
    } catch (err) {
      const { fields, message } = describeError(err)
      setPhotoError(Object.entries(fields).find(([k]) => k.startsWith('attachments'))?.[1] || message)
    } finally {
      setBusy(false)
    }
  }

  async function removePhoto(photo) {
    setBusy(true)
    try {
      await deleteCasePhoto(photo.attachment_id)
      setConfirmPhoto(null)
      await load()
      onChanged('Photo removed.')
    } catch (err) {
      setError(describeError(err).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={data ? `Disease case: ${data.tag_code}` : 'Disease case'}
      onClose={onClose}
      footer={data && (
        <>
          <button type="button" className="danger" onClick={() => onDelete(data)}>Delete case</button>
          <button type="button" className="secondary" onClick={() => onEdit(data)}>Edit details</button>
          <button type="button" className="secondary" onClick={onClose}>Close</button>
        </>
      )}
    >
      {error && <p className="notice error" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading...</p>}

      {data && (
        <>
          <dl className="profile-grid case-grid">
            <div><dt>Animal</dt><dd>{data.tag_code}{data.animal_name ? ` (${data.animal_name})` : ''}</dd></div>
            <div><dt>Species / age</dt><dd>{SPECIES[data.species]}, {formatAge(data.birth_date)}</dd></div>
            <div><dt>Disease / symptom</dt><dd>{data.disease_name}</dd></div>
            <div><dt>Reported</dt><dd>{formatDate(data.reported_on)}</dd></div>
            <div><dt>Severity</dt><dd><SeverityBadge severity={data.severity} /></dd></div>
            <div><dt>Status</dt><dd><CaseStatusBadge status={data.status} />{data.recovered_on && <span className="sub">on {formatDate(data.recovered_on)}</span>}</dd></div>
            <div className="wide"><dt>Treatment method</dt><dd className="plain">{data.treatment_method}</dd></div>
            {data.notes && <div className="wide"><dt>Notes</dt><dd className="plain">{data.notes}</dd></div>}
            <div><dt>Reported by</dt><dd>{data.reported_by_name}</dd></div>
            <div><dt>Last updated</dt><dd>{formatDateTime(data.updated_at)}</dd></div>
          </dl>

          <div className="status-update">
            <label htmlFor="case-status">Update status</label>
            <select id="case-status" value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
              {Object.entries(CASE_STATUS).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
            </select>
            <button type="button" className="primary inline" onClick={saveStatus} disabled={busy || newStatus === data.status}>Save status</button>
          </div>

          <h4 className="photos-title">Photos ({data.attachments.length})</h4>
          {data.attachments.length === 0
            ? <p className="muted">No photos attached.</p>
            : (
              <ul className="photo-grid">
                {data.attachments.map((p) => (
                  <li key={p.attachment_id}>
                    <AttachmentImage photo={p} />
                    <span className="photo-name">{p.original_filename}</span>
                    {confirmPhoto === p.attachment_id
                      ? <span className="photo-confirm">
                          <button type="button" className="danger small" onClick={() => removePhoto(p)} disabled={busy}>Yes, remove</button>
                          <button type="button" className="secondary small" onClick={() => setConfirmPhoto(null)}>No</button>
                        </span>
                      : <button type="button" className="link-inline" aria-label={`Remove photo ${p.original_filename}`} onClick={() => setConfirmPhoto(p.attachment_id)}>Remove</button>}
                  </li>
                ))}
              </ul>
            )}

          <PhotoPicker files={newPhotos} onChange={setNewPhotos} serverError={photoError} label="Add photos" />
          {newPhotos.length > 0 && <button type="button" className="secondary" onClick={uploadPhotos} disabled={busy}>Upload {newPhotos.length} photo{newPhotos.length === 1 ? '' : 's'}</button>}
        </>
      )}
    </Modal>
  )
}
