type WaveformProps = {
  /** Normalized peaks in 0..1, one per column. */
  peaks: readonly number[]
  /** Accessible description, e.g. "Recorded melody, 12 seconds". */
  label: string
  /** Playhead position in 0..1. */
  playhead?: number
  /** AI-generated audio uses the AI waveform color; provenance must also be labeled in the UI. */
  source?: 'human' | 'ai'
}

const HEIGHT = 100
const clamp = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))

export function Waveform({ peaks, label, playhead, source = 'human' }: WaveformProps) {
  const columns = Math.max(peaks.length, 1)
  const bars = peaks
    .map((peak, index) => {
      const half = (clamp(peak) * HEIGHT) / 2
      return `M${index + 0.5} ${HEIGHT / 2 - half}V${HEIGHT / 2 + half}`
    })
    .join('')
  return (
    <svg
      className="c10-waveform"
      data-source={source}
      role="img"
      aria-label={label}
      viewBox={`0 0 ${columns} ${HEIGHT}`}
      preserveAspectRatio="none"
    >
      <path d={bars} stroke="currentColor" strokeWidth={0.7} vectorEffect="non-scaling-stroke" />
      {playhead !== undefined && (
        <line
          data-part="playhead"
          x1={clamp(playhead) * columns}
          x2={clamp(playhead) * columns}
          y1={0}
          y2={HEIGHT}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  )
}
