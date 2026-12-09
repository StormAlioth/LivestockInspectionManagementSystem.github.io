import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import Modal from './Modal'
import { describeError } from '../api/client'
import { getQrTag } from '../api/health'

/** The printable QR tag for one animal. The code holds a random token, not the animal's ID. */
export default function QrTagModal({ animal, onClose }) {
  const [image, setImage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getQrTag(animal.livestock_id)
      .then((tag) => QRCode.toDataURL(tag.payload, { width: 300, margin: 2, errorCorrectionLevel: 'M' }))
      .then((url) => { if (!cancelled) setImage(url) })
      .catch((err) => { if (!cancelled) setError(describeError(err).message) })
    return () => { cancelled = true }
  }, [animal.livestock_id])

  return (
    <Modal
      title="QR tag"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="secondary" onClick={onClose}>Close</button>
          <button type="button" className="primary inline" disabled={!image} onClick={() => window.print()}>Print tag</button>
        </>
      }
    >
      {error && <p className="notice error" role="alert">{error}</p>}
      {!image && !error && <p className="muted">Creating the QR code...</p>}
      {image && (
        <div className="print-area qr-tag">
          <img src={image} alt={`QR tag for ${animal.tag_code}`} width="260" height="260" />
          <strong>{animal.tag_code}</strong>
          {animal.name && <span>{animal.name}</span>}
          <span className="muted">Scan with LIMS to open this animal&apos;s health record</span>
        </div>
      )}
    </Modal>
  )
}
