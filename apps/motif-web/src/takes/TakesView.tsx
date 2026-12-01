import { Button, Icon, type IconName } from '@cer10ai/spectrum'
import { useEffect, useRef, useState } from 'react'
import { fetchCapabilities, listProjects, type JobStatus, type ProjectSummary } from '../api'
import { formatDate } from '../format'
import { Capture } from '../record/Capture'
import { takePath } from '../router'
import { AUDIO_ACCEPT, useUpload } from './useUpload'

const STATUS: Record<JobStatus | 'none', { label: string; icon: IconName }> = {
  none: { label: 'Uploaded', icon: 'waveform' },
  queued: { label: 'Queued', icon: 'loop' },
  running: { label: 'Processing', icon: 'loop' },
  succeeded: { label: 'Transcribed', icon: 'check-circle' },
  failed: { label: 'Failed', icon: 'alert-circle' },
}

export function StatusLabel({ status }: { status: JobStatus | null }) {
  const { label, icon } = STATUS[status ?? 'none']
  return (
    <span className="takes-status" data-status={status ?? 'none'}>
      <Icon name={icon} size="sm" />
      {label}
    </span>
  )
}

type ListState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; projects: ProjectSummary[] }

export function TakesView() {
  const [maxBytes, setMaxBytes] = useState<number | null>(null)
  const [list, setList] = useState<ListState>({ status: 'loading' })
  const picker = useRef<HTMLInputElement>(null)
  const { busy, error, upload } = useUpload(maxBytes)

  useEffect(() => {
    listProjects()
      .then((projects) => setList({ status: 'ready', projects }))
      .catch(() => setList({ status: 'error' }))
    // The limit only enables an earlier, friendlier check; the server still enforces it.
    fetchCapabilities()
      .then((caps) => setMaxBytes(caps.max_upload_bytes))
      .catch(() => undefined)
  }, [])

  return (
    <>
      <h2>Takes</h2>
      <Capture busy={busy} onUpload={(blob, filename) => void upload(blob, filename, 'capture')}>
        <Button
          size="lg"
          variant="secondary"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          <Icon name="upload" />
          Upload a file
        </Button>
        <input
          ref={picker}
          type="file"
          hidden
          accept={AUDIO_ACCEPT}
          aria-label="Choose an audio file"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void upload(file, file.name, 'upload')
          }}
        />
      </Capture>
      {busy && <p role="status">Uploading…</p>}
      {error && <p role="alert">{error}</p>}

      <h3>Previous takes</h3>
      {list.status === 'loading' && <p>Loading…</p>}
      {list.status === 'error' && <p role="alert">Could not load your takes. Try again later.</p>}
      {list.status === 'ready' && list.projects.length === 0 && (
        <p className="takes-note">No takes yet. Record a melody or upload a file to start.</p>
      )}
      {list.status === 'ready' && list.projects.length > 0 && (
        <ul className="takes-list">
          {list.projects.map((project) => (
            <li key={project.id}>
              <a href={`#${takePath(project.id)}`}>
                <span className="takes-list-name">{project.name}</span>
                <span className="takes-list-meta">
                  <time dateTime={project.created_at}>{formatDate(project.created_at)}</time>
                  <StatusLabel status={project.latest_job_status} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
