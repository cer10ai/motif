import { Icon, type IconName } from '@cer10ai/spectrum'

type TransportProps = {
  playing: boolean
  recording?: boolean
  looping?: boolean
  /** Position readout, e.g. `00:12.4` or `3.2.1`. Rendered with tabular numerals. */
  position?: string
  /** Omit for a record-only transport (no play/pause button). */
  onPlay?: () => void
  onStop: () => void
  onRecord?: () => void
  onLoop?: () => void
}

function Control({
  action,
  icon,
  label,
  pressed,
  onClick,
}: {
  action: string
  icon: IconName
  label: string
  pressed?: boolean
  onClick: () => void
}) {
  return (
    <button type="button" data-action={action} aria-pressed={pressed} onClick={onClick}>
      <Icon name={icon} />
      <span className="c10-visually-hidden">{label}</span>
    </button>
  )
}

export function Transport({
  playing,
  recording = false,
  looping = false,
  position,
  onPlay,
  onStop,
  onRecord,
  onLoop,
}: TransportProps) {
  return (
    <div className="c10-transport" role="toolbar" aria-label="Transport">
      {onPlay && (
        <Control
          action="play"
          icon={playing ? 'pause' : 'play'}
          label={playing ? 'Pause' : 'Play'}
          pressed={playing}
          onClick={onPlay}
        />
      )}
      <Control action="stop" icon="stop" label="Stop" onClick={onStop} />
      {onRecord && (
        <Control action="record" icon="record" label="Record" pressed={recording} onClick={onRecord} />
      )}
      {onLoop && <Control action="loop" icon="loop" label="Loop" pressed={looping} onClick={onLoop} />}
      {position !== undefined && <output aria-label="Position">{position}</output>}
    </div>
  )
}
