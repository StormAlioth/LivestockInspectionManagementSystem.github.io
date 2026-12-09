import QRCode from 'qrcode'
import { describe, expect, it } from 'vitest'
import { cameraErrorMessage, decodeQrFromImageData } from '../utils/qr'
import { formatDateTime } from '../utils/format'

/** Draws a real QR code into raw pixels, the same form a camera frame or uploaded picture takes after decoding. */
function renderQr(text, { invert = false, scale = 6 } = {}) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const n = qr.modules.size
  const margin = 4 * scale
  const size = n * scale + 2 * margin
  const [bg, fg] = invert ? [0, 255] : [255, 0]
  const data = new Uint8ClampedArray(size * size * 4)
  for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = data[i + 2] = bg; data[i + 3] = 255 }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!qr.modules.get(x, y)) continue
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = ((margin + y * scale + dy) * size + margin + x * scale + dx) * 4
      data[i] = data[i + 1] = data[i + 2] = fg
    }
  }
  return { data, width: size, height: size }
}

const TAG = 'LIMS:3f2b8c1e-9d4a-4e7b-8a61-0c5d2e9f7b11'

describe('QR decoding (the real decoder, on real QR images)', () => {
  it('reads a LIMS tag back exactly', () => {
    expect(decodeQrFromImageData(renderQr(TAG))).toBe(TAG)
  })

  it('reads a small, low-resolution code like a camera far from the tag', () => {
    expect(decodeQrFromImageData(renderQr(TAG, { scale: 3 }))).toBe(TAG)
  })

  it('reads a light-on-dark code only in thorough (upload) mode', () => {
    const inverted = renderQr(TAG, { invert: true })
    expect(decodeQrFromImageData(inverted, true)).toBe(TAG)
    expect(decodeQrFromImageData(inverted, false)).toBeNull()      // live camera mode skips this for speed
  })

  it('returns the text of any QR code, so the server can reject foreign ones', () => {
    expect(decodeQrFromImageData(renderQr('https://example.com/menu'))).toBe('https://example.com/menu')
  })

  it('returns null for a picture with no QR code', () => {
    const blank = { data: new Uint8ClampedArray(120 * 120 * 4).fill(255), width: 120, height: 120 }
    expect(decodeQrFromImageData(blank, true)).toBeNull()
  })
})

describe('camera error messages', () => {
  it('explains a denied permission and points to the upload alternative', () => {
    const msg = cameraErrorMessage({ name: 'NotAllowedError' })
    expect(msg).toMatch(/denied/i)
    expect(msg).toMatch(/upload/i)
  })

  it('has a different message for each failure', () => {
    const names = ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'NotSupportedError', 'SomethingElse']
    expect(new Set(names.map((name) => cameraErrorMessage({ name }))).size).toBe(5)
  })
})

describe('date-time from the database', () => {
  it('reads "YYYY-MM-DD HH:MM:SS" (with a space) and ISO strings', () => {
    expect(formatDateTime('2026-10-15 09:30:00')).toContain('2026')
    expect(formatDateTime('2026-10-15T01:30:00.000000Z')).toContain('2026')
    expect(formatDateTime(null)).toBe('-')
    expect(formatDateTime('not a date')).toBe('-')
  })
})
