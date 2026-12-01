import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PianoRoll, type PianoRollNote } from './index'
import { clampNote, describeNote, dragMove, editNote, isBlackKey, neighbor, noteName } from './pianoRollMath'

afterEach(cleanup)

const note = (id: string, pitch: number, start: number, duration = 1, extra: Partial<PianoRollNote> = {}): PianoRollNote => ({ id, pitch, start, duration, ...extra })
const range = { lowPitch: 48, highPitch: 84, lengthBeats: 8 }

describe('piano roll math', () => {
  it('names notes and black keys', () => {
    expect(noteName(60)).toBe('C4')
    expect(noteName(70)).toBe('A♯4')
    expect(isBlackKey(61)).toBe(true)
    expect(isBlackKey(62)).toBe(false)
  })

  it('edits by semitone, octave, snap step, beat and length', () => {
    const n = note('a', 60, 2, 1)
    const none = { shift: false, alt: false }
    expect(editNote(n, 'ArrowUp', none, 0.25).pitch).toBe(61)
    expect(editNote(n, 'ArrowDown', { shift: true, alt: false }, 0.25).pitch).toBe(48)
    expect(editNote(n, 'ArrowRight', none, 0.25).start).toBe(2.25)
    expect(editNote(n, 'ArrowLeft', { shift: false, alt: true }, 0.25).start).toBe(1)
    expect(editNote(n, 'ArrowRight', { shift: true, alt: false }, 0.25).duration).toBe(1.25)
  })

  it('clamps notes into the clip and pitch range, with a minimum length', () => {
    expect(clampNote(note('a', 100, -3, 0.01), range, 0.25)).toMatchObject({ pitch: 84, start: 0, duration: 0.25 })
    expect(clampNote(note('a', 10, 7.5, 2), range, 0.25)).toMatchObject({ pitch: 48, start: 6 })
  })

  it('finds the neighbouring note to focus', () => {
    const a = note('a', 60, 0)
    const b = note('b', 64, 1)
    const c = note('c', 67, 2)
    expect(neighbor([c, a, b], a, 'ArrowRight')?.id).toBe('b')
    expect(neighbor([c, a, b], a, 'ArrowLeft')).toBeUndefined()
    expect(neighbor([a, b, c], b, 'ArrowUp')?.id).toBe('c')
    expect(neighbor([a, b, c], b, 'ArrowDown')?.id).toBe('a')
  })

  it('converts a drag to a snapped beat and semitone move', () => {
    expect(dragMove(note('a', 60, 1), 30, -25, 28, 12, 0.25)).toMatchObject({ start: 2, pitch: 62 })
  })

  it('describes a note for screen readers, including AI origin', () => {
    expect(describeNote(note('a', 60, 5, 2, { source: 'ai' }), 4)).toBe('C4, bar 2 beat 2, 2 beats, AI-generated')
  })
})

describe('PianoRoll', () => {
  const notes = [note('a', 60, 0), note('b', 64, 1)]

  it('exposes each note as a labelled toggle button with a single tab stop', () => {
    render(<PianoRoll label="Melody" notes={notes} lengthBeats={8} selectedId="b" />)
    expect(screen.getByRole('group', { name: 'Melody' })).toBeInTheDocument()
    const b = screen.getByRole('button', { name: 'E4, bar 1 beat 2, 1 beat' })
    expect(b).toHaveAttribute('aria-pressed', 'true')
    expect(b).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('button', { name: 'C4, bar 1 beat 1, 1 beat' })).toHaveAttribute('tabindex', '-1')
  })

  it('selects with Enter and moves focus with arrows until a note is selected', () => {
    const onSelect = vi.fn()
    render(<PianoRoll label="Melody" notes={notes} lengthBeats={8} onSelect={onSelect} />)
    const a = screen.getByRole('button', { name: /^C4/ })
    a.focus()
    fireEvent.keyDown(a, { key: 'ArrowRight' })
    expect(screen.getByRole('button', { name: /^E4/ })).toHaveFocus()
    fireEvent.keyDown(a, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledWith('a')
  })

  it('edits a selected note with the keyboard and deletes it', () => {
    const onNoteChange = vi.fn()
    const onNoteDelete = vi.fn()
    render(<PianoRoll label="Melody" notes={notes} lengthBeats={8} selectedId="a" onNoteChange={onNoteChange} onNoteDelete={onNoteDelete} />)
    const a = screen.getByRole('button', { name: /^C4/ })
    fireEvent.keyDown(a, { key: 'ArrowUp' })
    expect(onNoteChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', pitch: 61 }))
    fireEvent.keyDown(a, { key: 'ArrowLeft' })
    expect(onNoteChange).toHaveBeenLastCalledWith(expect.objectContaining({ start: 0 }))
    fireEvent.keyDown(a, { key: 'Delete' })
    expect(onNoteDelete).toHaveBeenCalledWith('a')
  })
})
