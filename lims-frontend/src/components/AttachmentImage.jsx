import { useEffect, useState } from 'react'
import { fetchPhotoBlob } from '../api/disease'

/** Shows one private disease photo: downloads it with the login cookie, then displays it. */
export default function AttachmentImage({ photo, className }) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let objectUrl = ''
    fetchPhotoBlob(photo.attachment_id)
      .then((blob) => { if (!cancelled) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl) } })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [photo.attachment_id])

  if (failed) return <span className="photo-missing">Photo unavailable</span>
  if (!url) return <span className="photo-loading" aria-label="Loading photo" />
  return <img src={url} alt={photo.original_filename} className={className} />
}
