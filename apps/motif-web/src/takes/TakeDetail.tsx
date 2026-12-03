import { Button, Dialog, Icon, Panel, ProvenanceBadge, TextField } from '@cer10ai/spectrum'
import { Waveform } from '@cer10ai/motif-ui'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  ApiError,
  assetContentUrl,
  createJob,
  deleteProject,
  getProject,
  renameProject,
  type Job,
  type JobTool,
  type ProjectDetail,
} from '../api'
import { useJobs } from '../jobs/useJobs'
import { navigate } from '../router'
import { Adjustments, type TranscribeOptions } from './Adjustments'
import { Exports } from './Exports'
import { JobProgress } from './JobProgress'
import { StatusLabel } from './TakesView'
import { Transcription } from './Transcription'
import {
  durationOf,
  isActive,
  newestFirst,
  normalizedAudio,
  originalAudio,
  peaksOf,
  pickTranscription,
} from './takeModel'

type LoadState =
  { status: 'loading' } | { status: 'missing' } | { status: 'error' } | { status: 'ready' }

function RenameForm({
  name,
  onSave,
  onCancel,
}: {
  name: string
  onSave: (name: string) => Promise<void>
  onCancel: () => void
}) {
  const [value, setValue] = useState(name)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = value.trim()
    if (!trimmed) return
    setSaving(true)
    await onSave(trimmed)
    setSaving(false)
  }

  return (
    <form className="takes-rename" onSubmit={(event) => void submit(event)}>
      <TextField
        label="Take name"
        value={value}
        maxLength={120}
        onChange={(event) => setValue(event.target.value)}
      />
      <div className="takes-actions">
        <Button type="submit" size="sm" disabled={saving || !value.trim()}>
          Save
        </Button>
        <Button variant="secondary" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

export function TakeDetail({ projectId }: { projectId: string }) {
  const [detail, setDetail] = useState<ProjectDetail | null>(null)
  const [load, setLoad] = useState<LoadState>({ status: 'loading' })
  const [preferredJobId, setPreferredJobId] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const reload = useCallback(
    () =>
      getProject(projectId)
        .then((project) => {
          setDetail(project)
          setLoad({ status: 'ready' })
        })
        .catch((err: unknown) => {
          setLoad(
            err instanceof ApiError && err.status === 404
              ? { status: 'missing' }
              : { status: 'error' },
          )
        }),
    [projectId],
  )

  useEffect(() => {
    void reload()
  }, [reload])

  const upsertJob = useCallback((job: Job) => {
    setDetail((current) => {
      if (!current) return current
      const exists = current.jobs.some((existing) => existing.id === job.id)
      const jobs = exists
        ? current.jobs.map((existing) => (existing.id === job.id ? job : existing))
        : [job, ...current.jobs]
      return { ...current, jobs }
    })
  }, [])

  const onJobUpdate = useCallback(
    (job: Job) => {
      upsertJob(job)
      if (job.status === 'succeeded') {
        if (job.tool === 'audio_to_midi') setPreferredJobId(job.id)
        void reload()
      }
    },
    [upsertJob, reload],
  )

  useJobs(detail?.jobs ?? [], onJobUpdate)

  const startJob = useCallback(
    async (tool: JobTool, assetId: string, options: Record<string, unknown>) => {
      setActionError(null)
      try {
        const job = await createJob(tool, assetId, options)
        // An identical finished job is reused by the server; its outputs just need to be fetched.
        onJobUpdate(job)
      } catch (err) {
        if (err instanceof ApiError && err.status === 429) {
          setActionError('Too many jobs are running right now. Try again shortly.')
        } else if (!(err instanceof ApiError && err.status === 401)) {
          setActionError('Could not start that job. Try again.')
        }
      }
    },
    [onJobUpdate],
  )

  async function rename(name: string) {
    setActionError(null)
    try {
      const project = await renameProject(projectId, name)
      setDetail((current) => (current ? { ...current, name: project.name } : current))
      setRenaming(false)
    } catch {
      setActionError('Could not rename the take. Try again.')
    }
  }

  async function remove() {
    setConfirmingDelete(false)
    setActionError(null)
    try {
      await deleteProject(projectId)
      navigate('/')
    } catch {
      setActionError('Could not delete the take. Try again.')
    }
  }

  const back = (
    <a className="takes-back" href="#/">
      <Icon name="chevron-left" size="sm" />
      All takes
    </a>
  )

  if (load.status !== 'ready' || !detail) {
    return (
      <>
        {back}
        {load.status === 'loading' && <p>Loading…</p>}
        {load.status === 'missing' && (
          <p role="alert">This take was not found. It may have been deleted.</p>
        )}
        {load.status === 'error' && <p role="alert">Could not load this take. Try again later.</p>}
      </>
    )
  }

  const original = originalAudio(detail.assets)
  const normalized = normalizedAudio(detail.assets, original)
  const peaks = peaksOf(normalized, original)
  const seconds = durationOf(normalized, original)
  const transcription = pickTranscription(detail.jobs, detail.assets, preferredJobId)
  const transcriptions = newestFirst(detail.jobs).filter((job) => job.tool === 'audio_to_midi')
  const running = transcriptions.find(isActive)
  const latest = transcriptions[0]
  const latestStatus = latest?.status ?? null

  const transcribe = (options: TranscribeOptions) => {
    if (original) void startJob('audio_to_midi', original.id, { ...options })
  }

  return (
    <>
      {back}
      <header className="takes-title">
        {renaming ? (
          <RenameForm name={detail.name} onSave={rename} onCancel={() => setRenaming(false)} />
        ) : (
          <>
            <h2>{detail.name}</h2>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Rename take"
              onClick={() => setRenaming(true)}
            >
              <Icon name="edit" size="sm" />
            </Button>
          </>
        )}
      </header>
      <StatusLabel status={latestStatus} />
      {actionError && <p role="alert">{actionError}</p>}

      {original && (
        <Panel className="takes-section" aria-labelledby="recording-heading">
          <div className="takes-heading-row">
            <h3 id="recording-heading">Original recording</h3>
            <ProvenanceBadge source="human" />
          </div>
          {peaks && (
            <div className="takes-wave">
              <Waveform
                peaks={peaks}
                label={
                  seconds === null
                    ? 'Recording waveform'
                    : `Recording waveform, ${Math.round(seconds)} seconds`
                }
              />
            </div>
          )}
          <audio
            className="takes-player"
            controls
            preload="metadata"
            src={assetContentUrl(original.id)}
            aria-label="Original recording"
          />
        </Panel>
      )}

      {running && (
        <Panel className="takes-section" aria-label="Transcription progress">
          <JobProgress job={running} label="Transcription progress" />
        </Panel>
      )}
      {!running && latest?.status === 'failed' && (
        <p role="alert">
          Transcription failed{latest.error ? `: ${latest.error}` : '.'} Adjust the settings and try
          again.
        </p>
      )}

      {transcription && <Transcription midi={transcription.midi} />}
      {original && <Adjustments busy={Boolean(running)} onTranscribe={transcribe} />}
      {transcription && (
        <Exports
          detail={detail}
          midi={transcription.midi}
          audio={normalized ?? original}
          startJob={startJob}
        />
      )}

      <div className="takes-actions">
        <Button variant="danger" onClick={() => setConfirmingDelete(true)}>
          <Icon name="trash" />
          Delete take
        </Button>
      </div>
      <Dialog
        open={confirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        title="Delete this take?"
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirmingDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void remove()}>
              Delete
            </Button>
          </>
        }
      >
        <p>
          “{detail.name}” and all its recordings, transcriptions and exports will be permanently
          deleted.
        </p>
      </Dialog>
    </>
  )
}
