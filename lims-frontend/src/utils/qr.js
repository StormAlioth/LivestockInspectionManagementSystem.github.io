import jsQR from 'jsqr'

/** Reads a QR code out of raw pixels (a camera frame or a decoded picture). Returns the text, or null. */
export function decodeQrFromImageData(imageData, thorough = false) {
  const hit = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: thorough ? 'attemptBoth' : 'dontInvert',   // thorough = also try light-on-dark codes
  })
  return hit ? hit.data : null
}

/** Reads a QR code from an uploaded picture file (LIMS_03_01_09). Resolves to the text, or null if there is none. */
export function decodeQrFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height))   // big photos are scaled down: faster, same result
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(decodeQrFromImageData(ctx.getImageData(0, 0, canvas.width, canvas.height), true))
      } catch (err) {
        reject(err)
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('The file is not a readable image.')) }
    img.src = url
  })
}

/** A message a farmer can act on, for every way the camera can fail (LIMS_03_01_12). */
export function cameraErrorMessage(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'Camera access was denied. Allow the camera for this site in your browser settings, or upload a QR image instead.'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No camera was found on this device. You can upload a QR image instead.'
    case 'NotReadableError':
    case 'TrackStartError':
      return 'The camera is being used by another app. Close it and try again, or upload a QR image instead.'
    case 'NotSupportedError':
      return 'This browser cannot open the camera on this page. The site must be opened on localhost or over HTTPS. You can upload a QR image instead.'
    default:
      return 'The camera could not be started. You can upload a QR image instead.'
  }
}
