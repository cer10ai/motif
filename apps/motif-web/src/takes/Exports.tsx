import { Button, Panel } from '@cer10ai/spectrum'
import type { Asset, Job, JobTool, ProjectDetail } from '../api'
import { DownloadLink } from './DownloadLink'
import { JobProgress } from './JobProgress'
import { exportState, type ExportState } from './takeModel'

type StartJob = (tool: JobTool, assetId: string, options: Record<string, unknown>) => Promise<void>

type ExportsProps = {
  detail: ProjectDetail
  midi: Asset
  /** Audio asset that audio exports are made from (normalized if available, else the original). */
  audio: Asset | undefined
  startJob: StartJob
}

function ExportRow({
  title,
  state,
  prepareLabel,
  onPrepare,
}: {
  title: string
  state: ExportState
  prepareLabel: string
  onPrepare: () => void
}) {
  const file = state.asset
  return (
    <li className="takes-export">
      <span className="takes-export-title">{title}</span>
      {file ? (
        <DownloadLink asset={file} label={`Download ${title}`} />
      ) : state.active ? (
        <JobProgress job={state.active} label={`Preparing ${title}`} />
      ) : (
        <>
          <Button variant="secondary" size="sm" onClick={onPrepare}>
            {prepareLabel}
          </Button>
          {state.failed && <FailedNote job={state.failed} />}
        </>
      )}
    </li>
  )
}

function FailedNote({ job }: { job: Job }) {
  return <p role="alert">Preparing failed{job.error ? `: ${job.error}` : '.'}</p>
}

export function Exports({ detail, midi, audio, startJob }: ExportsProps) {
  const audioExport = (format: 'wav' | 'mp3') =>
    exportState(
      detail,
      'convert_audio',
      audio?.id,
      (job) => job.input.options.format === format,
      (asset) => asset.kind === 'audio' && asset.format === format,
    )
  const scoreExport = (format: 'pdf' | 'musicxml') =>
    exportState(
      detail,
      'midi_to_score',
      midi.id,
      () => true,
      (asset) => asset.kind === 'score' && (asset.metadata.format ?? asset.format) === format,
    )

  const audioRow = (format: 'wav' | 'mp3', title: string) => (
    <ExportRow
      title={title}
      state={audioExport(format)}
      prepareLabel={`Prepare ${format.toUpperCase()}`}
      onPrepare={() => audio && void startJob('convert_audio', audio.id, { format })}
    />
  )
  const scoreRow = (format: 'pdf' | 'musicxml', title: string, prepareLabel: string) => (
    <ExportRow
      title={title}
      state={scoreExport(format)}
      prepareLabel={prepareLabel}
      onPrepare={() => void startJob('midi_to_score', midi.id, { title: detail.name })}
    />
  )

  return (
    <Panel className="takes-section" aria-labelledby="exports-heading">
      <h3 id="exports-heading">Exports</h3>
      <p className="takes-note">
        Drag the MIDI or audio file from the downloads into Ableton Live.
      </p>
      <ul className="takes-exports">
        <ExportRow
          title="MIDI"
          state={{ asset: midi }}
          prepareLabel=""
          onPrepare={() => undefined}
        />
        {audioRow('wav', 'Audio (WAV)')}
        {audioRow('mp3', 'Audio (MP3)')}
        {scoreRow('pdf', 'Sheet music (PDF)', 'Prepare PDF')}
        {scoreRow('musicxml', 'MusicXML', 'Prepare MusicXML')}
      </ul>
    </Panel>
  )
}
