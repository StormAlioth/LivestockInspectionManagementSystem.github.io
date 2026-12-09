import { useEffect, useMemo, useState } from 'react'
import { PHOTO_RULES, checkPhotos, formatFileSize } from '../utils/disease'

/**
 * Chooses PNG/JPG pictures with previews (LIMS_03_03_06). Bad files are explained straight away and never added.
 * `serverError` shows a message that came back from the server for any of the files.
 */
export default function PhotoPicker({ files, onChange, serverError, label = 'Photos (PNG or JPG, optional)' }) {
  const [problems, setProblems] = useState([])
  const previews = useMemo(() => files.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [files])

  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews])

  function onPick(event) {
    const chosen = Array.from(event.target.files ?? [])
    event.target.value = ''                      // so the same picture can be chosen again after removing it
    const { accepted, problems: found } = checkPhotos(chosen, files.length)
    setProblems(found)
    if (accepted.length) onChange([...files, ...accepted])
  }

  return (
    <div className="field photo-picker">
      <label htmlFor="photo-input">{label}</label>
      <input id="photo-input" type="file" accept={PHOTO_RULES.types.join(',')} multiple onChange={onPick} />
      <p className="hint">Up to {PHOTO_RULES.maxAtOnce} pictures, 5 MB each.</p>

      {previews.length > 0 && (
        <ul className="photo-previews">
          {previews.map(({ file, url }, i) => (
            <li key={`${file.name}-${i}`}>
              <img src={url} alt={`Preview of ${file.name}`} />
              <span className="photo-name">{file.name}</span>
              <span className="muted">{formatFileSize(file.size)}</span>
              <button type="button" className="link-inline" aria-label={`Remove ${file.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>Remove</button>
            </li>
          ))}
        </ul>
      )}

      {problems.map((p) => <p key={p} className="field-error" role="alert">{p}</p>)}
      {serverError && <p className="field-error" role="alert">{serverError}</p>}
    </div>
  )
}
