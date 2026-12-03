import { useCallback, useEffect, useRef, useState } from 'react'
import { pickMimeType } from './mime'

export type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'review' | 'error'

export interface Recorder {
  status: RecorderStatus
  elapsedMs: number
  /** Live input level in 0..1 while recording. */
  level: number
  /** The finished recording, available in `review`. */
  blob: Blob | null
  error: string | null
  start: () => Promise<void>
  stop: () => void
  reset: () => void
}

interface Session {
  dispose: () => void
  stop: () => void
}

// Echo cancellation, noise suppression and AGC are tuned for speech and would mangle a sung melody.
const AUDIO_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
}

function describeError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Microphone access was blocked. Allow it in your browser settings, or upload a file instead.'
  }
  if (name === 'NotFoundError') return 'No microphone was found. Upload a file instead.'
  return 'Could not start recording. Try again, or upload a file instead.'
}

function startMeter(stream: MediaStream, onLevel: (level: number) => void) {
  let frame = 0
  let context: AudioContext | null = null
  try {
    context = new AudioContext()
    void context.resume()
    const analyser = context.createAnalyser()
    analyser.fftSize = 1024
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Uint8Array(analyser.fftSize)
    const tick = () => {
      analyser.getByteTimeDomainData(samples)
      let peak = 0
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample - 128))
      onLevel(Math.min(1, peak / 128))
      frame = requestAnimationFrame(tick)
    }
    tick()
  } catch {
    // The meter is optional; recording works without it.
  }
  return () => {
    cancelAnimationFrame(frame)
    void context?.close().catch(() => undefined)
    onLevel(0)
  }
}

export function useRecorder(): Recorder {
  const [status, setStatus] = useState<RecorderStatus>('idle')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [level, setLevel] = useState(0)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [error, setError] = useState<string | null>(null)
  const session = useRef<Session | null>(null)
  const mounted = useRef(false)
  const starting = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      session.current?.dispose()
      session.current = null
    }
  }, [])

  const reset = useCallback(() => {
    session.current?.dispose()
    session.current = null
    setBlob(null)
    setError(null)
    setElapsedMs(0)
    setStatus('idle')
  }, [])

  const begin = useCallback(async () => {
    setBlob(null)
    setError(null)
    setElapsedMs(0)
    setStatus('requesting')

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS)
    } catch (err) {
      if (!mounted.current) return
      setError(describeError(err))
      setStatus('error')
      return
    }
    const stopTracks = () => stream.getTracks().forEach((track) => track.stop())
    if (!mounted.current) {
      stopTracks()
      return
    }

    let recorder: MediaRecorder
    try {
      const mimeType = pickMimeType()
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    } catch (err) {
      stopTracks()
      setError(describeError(err))
      setStatus('error')
      return
    }

    const chunks: Blob[] = []
    const stopMeter = startMeter(stream, setLevel)
    const startedAt = Date.now()
    const timer = setInterval(() => setElapsedMs(Date.now() - startedAt), 200)

    const dispose = () => {
      recorder.ondataavailable = null
      recorder.onstop = null
      recorder.onerror = null
      if (recorder.state !== 'inactive') recorder.stop()
      clearInterval(timer)
      stopMeter()
      stopTracks()
      session.current = null
    }

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    recorder.onerror = () => {
      dispose()
      setError('Recording failed. Try again, or upload a file instead.')
      setStatus('error')
    }
    recorder.onstop = () => {
      const type = recorder.mimeType || chunks[0]?.type || ''
      const duration = Date.now() - startedAt
      dispose()
      if (chunks.length === 0) {
        setError('Nothing was recorded. Try again.')
        setStatus('error')
        return
      }
      setElapsedMs(duration)
      setBlob(new Blob(chunks, { type }))
      setStatus('review')
    }

    session.current = {
      dispose,
      stop: () => recorder.state !== 'inactive' && recorder.stop(),
    }
    recorder.start(1000)
    setStatus('recording')
  }, [])

  const start = useCallback(async () => {
    if (session.current || starting.current) return
    starting.current = true
    try {
      await begin()
    } finally {
      starting.current = false
    }
  }, [begin])

  const stop = useCallback(() => session.current?.stop(), [])

  return { status, elapsedMs, level, blob, error, start, stop, reset }
}
