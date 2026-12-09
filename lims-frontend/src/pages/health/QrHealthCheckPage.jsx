import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import QrScanner from '../../components/QrScanner'
import StatusBadge from '../../components/StatusBadge'
import { describeError } from '../../api/client'
import { lookupQr } from '../../api/health'
import { decodeQrFromFile } from '../../utils/qr'
import { formatDateTime } from '../../utils/format'
import { SPECIES, formatAge, formatWeight } from '../../utils/livestock'
import RecordInspectionModal from './RecordInspectionModal'

/** QR Health Check (sketch 5.8, LIMS_03_01_07 to 03_01_13). */
export default function QrHealthCheckPage() {
  const [animal, setAnimal] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState('')
  const [inspecting, setInspecting] = useState(false)

  const handleCode = useCallback(async (code) => {
    setError('')
    setFlash('')
    setBusy(true)
    try {
      setAnimal(await lookupQr(code))
    } catch (err) {
      setAnimal(null)
      const { fields, message } = describeError(err)
      setError(fields.code || message)
    } finally {
      setBusy(false)
    }
  }, [])

  const showCameraError = useCallback((message) => { setAnimal(null); setError(message) }, [])

  async function onFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''           // lets the same file be picked again
    if (!file) return

    setError('')
    setFlash('')
    setBusy(true)

    let text
    try {
      text = await decodeQrFromFile(file)
    } catch {
      setAnimal(null)
      setError('This file could not be read as an image.')
      setBusy(false)
      return
    }
    if (!text) {
      setAnimal(null)
      setError('No QR code could be found in this image. Try a clearer, closer photo.')
      setBusy(false)
      return
    }
    await handleCode(text)            // looks the tag up (and clears the busy flag itself)
  }

  return (
    <>
      <p className="breadcrumb"><Link to="/health/inspections">Inspection Records</Link> &rsaquo; QR Health Check</p>
      <h2 className="section-title">QR Health Check</h2>

      <div className="scan-grid">
        <section className="card">
          <h3>Scan cow QR tag</h3>
          <QrScanner onDetected={handleCode} onCameraError={showCameraError} />
          <p className="or-divider"><span>OR</span></p>
          <label className="file-button secondary-look">
            Upload QR image
            <input type="file" accept="image/*" className="sr-input" onChange={onFile} />
          </label>
        </section>

        <section className="card" aria-live="polite">
          <h3>Scanned result</h3>
          {busy && <p className="muted">Looking up the tag...</p>}
          {error && <p className="notice error" role="alert">{error}</p>}
          {flash && <p className="notice success" role="status">{flash}</p>}
          {!animal && !error && !busy && <p className="muted">Scan a tag or upload a QR image to see the animal&apos;s details here.</p>}

          {animal && (
            <div className="scan-result">
              <div className="scan-result-head">
                <div>
                  <strong className="scan-name">{animal.name ?? animal.tag_code}</strong>
                  <span className="muted">{SPECIES[animal.species]} &middot; {animal.breed}</span>
                </div>
                <StatusBadge status={animal.health_status} />
              </div>
              <dl>
                <dt>ID</dt><dd>{animal.tag_code}</dd>
                <dt>Species</dt><dd>{SPECIES[animal.species]}{animal.species === 'CHICKEN' ? ` (${animal.quantity} birds)` : ''}</dd>
                <dt>Age</dt><dd>{formatAge(animal.birth_date)}</dd>
                <dt>Latest weight</dt><dd>{formatWeight(animal.latest_weight_kg)}</dd>
                <dt>Location</dt><dd>{animal.location_name ?? 'Not set'}</dd>
                <dt>Last inspected</dt><dd>{animal.last_inspected_at ? formatDateTime(animal.last_inspected_at) : 'Never'}</dd>
              </dl>
              <div className="scan-actions">
                <button type="button" className="primary inline" onClick={() => setInspecting(true)}>Record inspection</button>
                <Link to={`/livestock/${animal.livestock_id}`} className="button-link secondary-look">Open full health record</Link>
              </div>
            </div>
          )}
        </section>
      </div>

      {inspecting && animal && (
        <RecordInspectionModal
          animal={animal}
          method="QR_SCAN"
          onClose={() => setInspecting(false)}
          onSaved={(updated, text) => { setInspecting(false); setAnimal((a) => ({ ...a, ...updated })); setFlash(text) }}
        />
      )}
    </>
  )
}
