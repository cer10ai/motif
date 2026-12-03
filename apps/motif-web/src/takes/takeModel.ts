import type { Asset, Job, MidiMetadata, MidiNote, ProjectDetail } from '../api'

export const isActive = (job: Job) => job.status === 'queued' || job.status === 'running'

export const newestFirst = (jobs: readonly Job[]) =>
  [...jobs].sort((a, b) => b.created_at.localeCompare(a.created_at))

export function outputAssets(job: Job, assets: readonly Asset[]): Asset[] {
  return assets.filter((asset) => job.output_asset_ids.includes(asset.id))
}

export function originalAudio(assets: readonly Asset[]): Asset | undefined {
  const audio = assets.filter((asset) => asset.kind === 'audio')
  return audio.find((asset) => asset.parent_id === null && asset.source !== 'derived') ?? audio[0]
}

export function normalizedAudio(
  assets: readonly Asset[],
  original: Asset | undefined,
): Asset | undefined {
  return assets.find(
    (asset) =>
      asset.kind === 'audio' && asset.source === 'derived' && asset.parent_id === original?.id,
  )
}

export function peaksOf(...assets: (Asset | undefined)[]): number[] | null {
  for (const asset of assets) {
    const peaks = asset?.metadata.peaks
    if (Array.isArray(peaks) && peaks.length > 0) return peaks as number[]
  }
  return null
}

export function durationOf(...assets: (Asset | undefined)[]): number | null {
  for (const asset of assets) {
    const seconds = asset?.metadata.duration_s
    if (typeof seconds === 'number') return seconds
  }
  return null
}

export interface Transcription {
  job: Job
  midi: Asset
}

/** The transcription to show: the preferred job once it succeeded, else the newest succeeded one. */
export function pickTranscription(
  jobs: readonly Job[],
  assets: readonly Asset[],
  preferredJobId: string | null,
): Transcription | null {
  const succeeded = newestFirst(jobs).filter(
    (job) => job.tool === 'audio_to_midi' && job.status === 'succeeded',
  )
  const ordered = [...succeeded.filter((job) => job.id === preferredJobId), ...succeeded]
  for (const job of ordered) {
    const midi = outputAssets(job, assets).find((asset) => asset.kind === 'midi')
    if (midi) return { job, midi }
  }
  return null
}

export function midiMetadata(asset: Asset): MidiMetadata {
  const meta = asset.metadata as Partial<MidiMetadata>
  const notes: MidiNote[] = Array.isArray(meta.notes) ? meta.notes : []
  const end = notes.reduce((max, note) => Math.max(max, note.start + note.duration), 0)
  return {
    tempo_bpm: meta.tempo_bpm ?? 0,
    key: meta.key ?? '',
    time_signature: meta.time_signature ?? '4/4',
    length_beats: meta.length_beats || Math.ceil(end) || 4,
    duration_s: meta.duration_s ?? 0,
    notes,
  }
}

/** Pitch window around the notes, padded so the roll adapts to the melody's range. */
export function pitchRange(notes: readonly MidiNote[]): {
  lowPitch: number
  highPitch: number
} {
  if (notes.length === 0) return { lowPitch: 55, highPitch: 79 }
  let low = Math.min(...notes.map((note) => note.pitch)) - 2
  let high = Math.max(...notes.map((note) => note.pitch)) + 2
  while (high - low < 11) {
    low -= 1
    high += 1
  }
  return { lowPitch: Math.max(0, low), highPitch: Math.min(127, high) }
}

export function beatsPerBar(timeSignature: string): number {
  const [num, den] = timeSignature.split('/').map(Number)
  return num && den ? (num * 4) / den : 4
}

export interface ExportState {
  asset?: Asset
  active?: Job
  failed?: Job
}

/** Finds the result of an export job for `assetId`: a finished output, a running job, or the newest failure. */
export function exportState(
  detail: Pick<ProjectDetail, 'assets' | 'jobs'>,
  tool: Job['tool'],
  assetId: string | undefined,
  matches: (job: Job) => boolean,
  pick: (asset: Asset) => boolean,
): ExportState {
  if (!assetId) return {}
  const jobs = newestFirst(detail.jobs).filter(
    (job) => job.tool === tool && job.input.asset_id === assetId && matches(job),
  )
  for (const job of jobs) {
    if (job.status !== 'succeeded') continue
    const asset = outputAssets(job, detail.assets).find(pick)
    if (asset) return { asset }
  }
  const active = jobs.find(isActive)
  if (active) return { active }
  return { failed: jobs.find((job) => job.status === 'failed') }
}
