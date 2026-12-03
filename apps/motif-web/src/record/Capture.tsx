import { Button, Icon, Panel } from '@cer10ai/spectrum'
import { AudioMeter, Transport } from '@cer10ai/motif-ui'
import { useEffect, useRef, type ReactNode } from 'react'
import { formatClock } from '../format'
import { supportsRecording, recordingFilename } from './mime'
import { useRecorder } from './useRecorder'
import { useWakeLock } from './useWakeLock'

type CaptureProps = {
  /** Uploads the finished recording. The recording stays in review until the user discards it, so a failure can be retried. */
  onUpload: (blob: Blob, filename: string) => void
  busy: boolean
  /** Extra actions shown next to the record button, e.g. the file picker. */
  children?: ReactNode
}

function ReviewPlayer({ blob }: { blob: Blob }) {
  const audio = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (audio.current) audio.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return <audio ref={audio} controls className="takes-player" aria-label="Your recording" />
}

export function Capture({ onUpload, busy, children }: CaptureProps) {
  const recorder = useRecorder()
  const { status, blob } = recorder
  useWakeLock(status === 'recording')
  const canRecord = supportsRecording()

  return (
    <>
      <div className="takes-actions">
        {canRecord ? (
          <Button size="lg" onClick={() => void recorder.start()} disabled={status !== 'idle'}>
            <Icon name="mic" />
            Record a melody
          </Button>
        ) : (
          <p className="takes-note">
            <Icon name="info" size="sm" />
            Recording is not available in this browser, so upload an audio file instead.
          </p>
        )}
        {children}
      </div>

      {status !== 'idle' && (
        <Panel className="takes-recorder" aria-label="Recorder">
          {status === 'requesting' && <p role="status">Waiting for microphone permission…</p>}

          {status === 'recording' && (
            <>
              <Transport
                playing={false}
                recording
                position={formatClock(recorder.elapsedMs)}
                onRecord={() => undefined}
                onStop={recorder.stop}
              />
              <AudioMeter level={recorder.level} label="Input level" orientation="horizontal" />
              <p className="takes-note">
                <Icon name="info" size="sm" />
                Keep the screen on while recording.
              </p>
            </>
          )}

          {status === 'review' && blob && (
            <>
              <ReviewPlayer blob={blob} />
              <div className="takes-actions">
                <Button
                  variant="ai"
                  disabled={busy}
                  onClick={() => onUpload(blob, recordingFilename(blob.type))}
                >
                  <Icon name="sparkles" />
                  {busy ? 'Uploading…' : 'Transcribe'}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => recorder.reset()}>
                  Discard
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    recorder.reset()
                    void recorder.start()
                  }}
                >
                  Record again
                </Button>
              </div>
            </>
          )}

          {status === 'error' && (
            <>
              <p role="alert">{recorder.error}</p>
              <div className="takes-actions">
                <Button onClick={() => void recorder.start()}>Try again</Button>
                <Button variant="secondary" onClick={recorder.reset}>
                  Close
                </Button>
              </div>
            </>
          )}
        </Panel>
      )}
    </>
  )
}
