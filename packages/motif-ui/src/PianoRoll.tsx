import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import {
  clampNote,
  describeNote,
  dragMove,
  editNote,
  isBlackKey,
  neighbor,
  noteName,
  type EditKey,
  type PianoRollNote,
} from './pianoRollMath'

export type { PianoRollNote }

type PianoRollProps = {
  notes: readonly PianoRollNote[]
  lengthBeats: number
  label: string
  beatsPerBar?: number
  lowPitch?: number
  highPitch?: number
  /** Edit granularity in beats. */
  snap?: number
  selectedId?: string | null
  /** Playhead position in beats. */
  playhead?: number
  onSelect?: (id: string | null) => void
  /** Receives the edited note (keyboard or drag), already snapped and clamped to the clip. */
  onNoteChange?: (note: PianoRollNote) => void
  onNoteDelete?: (id: string) => void
}

const KEYS_WIDTH = 44
const RULER = 16
const ROW = 12
const BEAT = 28
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

/**
 * A piano roll for short clips: a keyboard column, a beat/bar grid and notes.
 *
 * Keyboard: Tab to a note, arrows move focus between notes; Enter or Space selects it for editing
 * (arrows then move it, Shift+Up/Down an octave, Shift+Left/Right resize, Alt+Left/Right a beat);
 * Delete removes it; Escape deselects. Pointer: tap to select, drag a selected note to move it.
 */
export function PianoRoll({
  notes,
  lengthBeats,
  label,
  beatsPerBar = 4,
  lowPitch = 48,
  highPitch = 84,
  snap = 0.25,
  selectedId = null,
  playhead,
  onSelect,
  onNoteChange,
  onNoteDelete,
}: PianoRollProps) {
  const range = { lowPitch, highPitch, lengthBeats }
  const rows = highPitch - lowPitch + 1
  const width = KEYS_WIDTH + lengthBeats * BEAT
  const height = RULER + rows * ROW
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ note: PianoRollNote; x: number; y: number } | null>(null)
  const focusable = notes.find((n) => n.id === selectedId) ?? notes[0]

  const y = (pitch: number) => RULER + (highPitch - pitch) * ROW
  const x = (beat: number) => KEYS_WIDTH + beat * BEAT

  function focusNote(id: string) {
    svg.current?.querySelector<SVGElement>(`[data-note-id="${CSS.escape(id)}"]`)?.focus()
  }

  function onKeyDown(event: KeyboardEvent<SVGElement>, note: PianoRollNote) {
    const selected = note.id === selectedId
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect?.(selected ? null : note.id)
    } else if (event.key === 'Escape') {
      onSelect?.(null)
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
      event.preventDefault()
      onNoteDelete?.(note.id)
    } else if (ARROWS.has(event.key)) {
      event.preventDefault()
      if (selected) {
        onNoteChange?.(clampNote(editNote(note, event.key as EditKey, { shift: event.shiftKey, alt: event.altKey }, snap), range, snap))
      } else {
        const next = neighbor(notes, note, event.key as EditKey)
        if (next) focusNote(next.id)
      }
    }
  }

  function onPointerDown(event: PointerEvent<SVGElement>, note: PianoRollNote) {
    onSelect?.(note.id)
    if (note.id === selectedId && onNoteChange) {
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { note, x: event.clientX, y: event.clientY }
    }
  }

  function onPointerMove(event: PointerEvent<SVGElement>) {
    const start = drag.current
    const box = svg.current?.getBoundingClientRect()
    if (!start || !box || box.width === 0) return
    const scale = box.width / width
    const moved = dragMove(start.note, event.clientX - start.x, event.clientY - start.y, BEAT * scale, ROW * scale, snap)
    onNoteChange?.(clampNote(moved, range, snap))
  }

  return (
    <svg
      ref={svg}
      className="c10-pianoroll"
      role="group"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      {Array.from({ length: rows }, (_, i) => {
        const pitch = highPitch - i
        return (
          <g key={pitch} aria-hidden="true">
            <rect className="c10-pianoroll-row" data-black={isBlackKey(pitch) || undefined} x={KEYS_WIDTH} y={y(pitch)} width={lengthBeats * BEAT} height={ROW} />
            <rect className="c10-pianoroll-key" data-black={isBlackKey(pitch) || undefined} x={0} y={y(pitch)} width={KEYS_WIDTH} height={ROW} />
            {pitch % 12 === 0 && (
              <text className="c10-pianoroll-label" x={KEYS_WIDTH - 4} y={y(pitch) + ROW - 3} textAnchor="end">
                {noteName(pitch)}
              </text>
            )}
          </g>
        )
      })}
      {Array.from({ length: Math.floor(lengthBeats) + 1 }, (_, beat) => (
        <g key={beat} aria-hidden="true">
          <line className="c10-pianoroll-grid" data-bar={beat % beatsPerBar === 0 || undefined} x1={x(beat)} x2={x(beat)} y1={RULER} y2={height} />
          {beat % beatsPerBar === 0 && beat < lengthBeats && (
            <text className="c10-pianoroll-label" x={x(beat) + 3} y={RULER - 4}>
              {beat / beatsPerBar + 1}
            </text>
          )}
        </g>
      ))}
      {notes.map((note) => {
        const selected = note.id === selectedId
        return (
          <rect
            key={note.id}
            className="c10-pianoroll-note"
            data-note-id={note.id}
            data-source={note.source}
            data-selected={selected || undefined}
            role="button"
            aria-pressed={selected}
            aria-label={describeNote(note, beatsPerBar)}
            tabIndex={note === focusable ? 0 : -1}
            x={x(note.start)}
            y={y(note.pitch) + 1}
            width={Math.max(note.duration * BEAT - 1, 2)}
            height={ROW - 2}
            rx={2}
            style={{ opacity: 0.55 + 0.45 * ((note.velocity ?? 100) / 127) }}
            onKeyDown={(event) => onKeyDown(event, note)}
            onPointerDown={(event) => onPointerDown(event, note)}
            onPointerMove={onPointerMove}
          />
        )
      })}
      {playhead !== undefined && (
        <line className="c10-pianoroll-playhead" aria-hidden="true" x1={x(playhead)} x2={x(playhead)} y1={0} y2={height} />
      )}
    </svg>
  )
}
