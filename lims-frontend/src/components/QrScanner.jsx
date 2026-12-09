import { useCallback, useEffect, useRef, useState } from 'react'
import { cameraErrorMessage, decodeQrFromImageData } from '../utils/qr'

/**
 * Live camera scanner with an on-screen frame to line the QR code up in (LIMS_03_01_08).
 * The camera only starts when the user presses "Start camera", so the permission question has a clear reason.
 * Calls onDetected(text) once, then switches the camera off. Calls onCameraError(message) if the camera cannot be used.
 */
export default function QrScanner({ onDetected, onCameraError }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [active, setActive] = useState(false)

  const releaseCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }, [])

  const stop = useCallback(() => { releaseCamera(); setActive(false) }, [releaseCamera])

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      onCameraError(cameraErrorMessage({ name: 'NotSupportedError' }))
      return
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      setActive(true)
    } catch (err) {
      onCameraError(cameraErrorMessage(err))
    }
  }

  // While the camera is on: look at a video frame about 7 times a second until a QR code is found.
  useEffect(() => {
    if (!active) return undefined
    const video = videoRef.current
    video.srcObject = streamRef.current
    video.play?.()

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    let timer = null
    let finished = false

    const tick = () => {
      if (finished) return
      if (video.readyState >= 2 && video.videoWidth) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        const text = decodeQrFromImageData(ctx.getImageData(0, 0, canvas.width, canvas.height))
        if (text) {
          finished = true
          stop()
          onDetected(text)
          return
        }
      }
      timer = setTimeout(tick, 140)
    }
    tick()

    return () => { finished = true; clearTimeout(timer) }
  }, [active, stop, onDetected])

  useEffect(() => releaseCamera, [releaseCamera])   // leaving the page switches the camera off

  return (
    <div className="scanner">
      <div className={`scanner-view${active ? ' on' : ''}`}>
        <video ref={videoRef} muted playsInline aria-label="Camera preview" />
        <div className="scanner-guide" aria-hidden="true"><span /><span /><span /><span /></div>
        {!active && <p className="scanner-idle">Camera is off</p>}
      </div>
      <p className="muted scanner-hint">Align the QR code inside the frame to view the animal&apos;s health info.</p>
      {active
        ? <button type="button" className="secondary" onClick={stop}>Stop camera</button>
        : <button type="button" className="primary inline" onClick={start}>Start camera</button>}
    </div>
  )
}
