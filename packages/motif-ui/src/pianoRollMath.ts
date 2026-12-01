export type PianoRollNote = {
  id: string
  /** MIDI note number, 60 = C4. */
  pitch: number
  /** Start in beats from the beginning of the clip. */
  start: number
  /** Length in beats. */
  duration: number
  /** MIDI velocity 1..127. */
  velocity?: number
  /** AI-generated notes use the AI color and are announced as AI. */
  source?: 'human' | 'ai'
}

export type Range = { lowPitch: number; highPitch: number; lengthBeats: number }

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const BLACK = new Set([1, 3, 6, 8, 10])

/** `60` -> `C4`. */
export const noteName = (pitch: number) => `${NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`

export const isBlackKey = (pitch: number) => BLACK.has(pitch % 12)

export const snapTo = (beats: number, step: number) => Math.round(beats / step) * step

/** Keeps a note inside the visible pitch range and clip, and at least one snap step long. */
export function clampNote(note: PianoRollNote, { lowPitch, highPitch, lengthBeats }: Range, step: number): PianoRollNote {
  const duration = Math.min(Math.max(note.duration, step), lengthBeats)
  return {
    ...note,
    duration,
    pitch: Math.min(Math.max(note.pitch, lowPitch), highPitch),
    start: Math.min(Math.max(note.start, 0), lengthBeats - duration),
  }
}

export type EditKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'

/**
 * Keyboard edit of a selected note: arrows move by a semitone or a snap step; Shift+Up/Down moves
 * an octave and Shift+Left/Right resizes; Alt+Left/Right moves by a whole beat.
 */
export function editNote(note: PianoRollNote, key: EditKey, mods: { shift: boolean; alt: boolean }, step: number): PianoRollNote {
  const sign = key === 'ArrowUp' || key === 'ArrowRight' ? 1 : -1
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    return { ...note, pitch: note.pitch + sign * (mods.shift ? 12 : 1) }
  }
  if (mods.shift) return { ...note, duration: note.duration + sign * step }
  return { ...note, start: note.start + sign * (mods.alt ? 1 : step) }
}

/** Next note to focus: time order for left/right, nearest in time for up/down by pitch. */
export function neighbor(notes: readonly PianoRollNote[], from: PianoRollNote, key: EditKey): PianoRollNote | undefined {
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const ordered = [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch)
    return ordered[ordered.indexOf(ordered.find((n) => n.id === from.id)!) + (key === 'ArrowRight' ? 1 : -1)]
  }
  const direction = key === 'ArrowUp' ? 1 : -1
  return notes
    .filter((n) => Math.sign(n.pitch - from.pitch) === direction)
    .sort((a, b) => Math.abs(a.pitch - from.pitch) - Math.abs(b.pitch - from.pitch) || Math.abs(a.start - from.start) - Math.abs(b.start - from.start))[0]
}

/** A pointer drag in pixels -> beats and semitones, for a clip drawn `pxPerBeat` x `pxPerRow` per unit. */
export function dragMove(note: PianoRollNote, dxPx: number, dyPx: number, pxPerBeat: number, pxPerRow: number, step: number): PianoRollNote {
  return { ...note, start: snapTo(note.start + dxPx / pxPerBeat, step), pitch: note.pitch - Math.round(dyPx / pxPerRow) }
}

/** Screen-reader description of a note. */
export function describeNote(note: PianoRollNote, beatsPerBar: number) {
  const bar = Math.floor(note.start / beatsPerBar) + 1
  const beat = (note.start % beatsPerBar) + 1
  const plural = note.duration === 1 ? 'beat' : 'beats'
  const origin = note.source === 'ai' ? ', AI-generated' : ''
  return `${noteName(note.pitch)}, bar ${bar} beat ${beat}, ${note.duration} ${plural}${origin}`
}
