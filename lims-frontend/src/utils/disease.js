// Labels and photo rules for disease records.

export const CASE_STATUS = {
  WARNING:         { label: 'Warning',         tone: 'warn' },
  UNDER_TREATMENT: { label: 'Under treatment', tone: 'treat' },
  RECOVERED:       { label: 'Recovered',       tone: 'ok' },
}

export const SEVERITY = {
  MILD:     { label: 'Mild',     tone: 'ok' },
  MODERATE: { label: 'Moderate', tone: 'warn' },
  SEVERE:   { label: 'Severe',   tone: 'bad' },
}

// Must match the server's rules (PNG or JPG, 5 MB each, a few at a time). The server checks again.
export const PHOTO_RULES = { maxAtOnce: 5, maxBytes: 5 * 1024 * 1024, types: ['image/png', 'image/jpeg'] }

/**
 * Splits chosen files into the ones we can send and plain-language problems for the rest,
 * so the farmer hears about a bad file immediately instead of after the upload.
 */
export function checkPhotos(files, alreadyChosen = 0) {
  const accepted = []
  const problems = []
  for (const file of files) {
    if (!PHOTO_RULES.types.includes(file.type)) {
      problems.push(`${file.name}: only PNG or JPG pictures can be attached.`)
    } else if (file.size > PHOTO_RULES.maxBytes) {
      problems.push(`${file.name}: this picture is larger than 5 MB.`)
    } else if (alreadyChosen + accepted.length >= PHOTO_RULES.maxAtOnce) {
      problems.push(`${file.name}: you can attach at most ${PHOTO_RULES.maxAtOnce} pictures at a time.`)
    } else {
      accepted.push(file)
    }
  }
  return { accepted, problems }
}

export function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
