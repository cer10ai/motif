import { Panel, ProvenanceBadge } from '@cer10ai/spectrum'
import { PianoRoll } from '@cer10ai/motif-ui'
import type { Asset } from '../api'
import { beatsPerBar, midiMetadata, pitchRange } from './takeModel'

/** The transcribed melody, read-only, labeled as AI-derived with text and an icon. */
export function Transcription({ midi }: { midi: Asset }) {
  const meta = midiMetadata(midi)
  const range = pitchRange(meta.notes)
  const summary = [
    meta.tempo_bpm > 0 && `${Math.round(meta.tempo_bpm)} BPM`,
    meta.key,
    meta.time_signature,
    `${meta.notes.length} ${meta.notes.length === 1 ? 'note' : 'notes'}`,
  ].filter(Boolean)

  return (
    <Panel className="takes-section" aria-labelledby="transcription-heading">
      <div className="takes-heading-row">
        <h3 id="transcription-heading">Transcription</h3>
        <span className="takes-provenance">
          <ProvenanceBadge source="ai" />
          AI-transcribed
        </span>
      </div>
      <p className="c10-data takes-summary">{summary.join(' · ')}</p>
      <div className="takes-roll">
        {/* Natural size of the roll (keys column + 28 units per beat), so long takes scroll instead of shrinking. */}
        <div style={{ minInlineSize: 44 + meta.length_beats * 28 }}>
          <PianoRoll
            notes={meta.notes}
            lengthBeats={meta.length_beats}
            beatsPerBar={beatsPerBar(meta.time_signature)}
            label={`Transcribed melody, ${meta.notes.length} notes`}
            {...range}
          />
        </div>
      </div>
    </Panel>
  )
}
