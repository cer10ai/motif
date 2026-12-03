import { Button, Icon, Panel, Select, Slider, TextField } from '@cer10ai/spectrum'
import { useState, type FormEvent } from 'react'

export interface TranscribeOptions {
  quantize: string
  min_note_ms: number
  tempo_bpm?: number
}

const QUANTIZE = ['1/4', '1/8', '1/16', '1/32']
const MIN_TEMPO = 30
const MAX_TEMPO = 300

type AdjustmentsProps = {
  busy: boolean
  onTranscribe: (options: TranscribeOptions) => void
}

/** The quick edit step: tweak how the recording is turned into notes, then transcribe again. */
export function Adjustments({ busy, onTranscribe }: AdjustmentsProps) {
  const [quantize, setQuantize] = useState('1/16')
  const [tempo, setTempo] = useState('')
  const [minNoteMs, setMinNoteMs] = useState(50)

  const tempoValue = tempo.trim() === '' ? undefined : Number(tempo)
  const tempoInvalid =
    tempoValue !== undefined &&
    !(Number.isFinite(tempoValue) && tempoValue >= MIN_TEMPO && tempoValue <= MAX_TEMPO)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (tempoInvalid) return
    onTranscribe({
      quantize,
      min_note_ms: minNoteMs,
      ...(tempoValue !== undefined && { tempo_bpm: tempoValue }),
    })
  }

  return (
    <Panel className="takes-section" aria-labelledby="adjust-heading">
      <h3 id="adjust-heading">Adjustments</h3>
      <form className="takes-form" onSubmit={submit}>
        <Select
          label="Quantization"
          value={quantize}
          onChange={(event) => setQuantize(event.target.value)}
        >
          {QUANTIZE.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
        <TextField
          label="Tempo override (BPM)"
          type="number"
          inputMode="numeric"
          min={MIN_TEMPO}
          max={MAX_TEMPO}
          placeholder="Auto"
          hint="Leave blank to detect the tempo."
          value={tempo}
          error={tempoInvalid ? `Enter a tempo from ${MIN_TEMPO} to ${MAX_TEMPO}.` : undefined}
          onChange={(event) => setTempo(event.target.value)}
        />
        <Slider
          label="Minimum note length"
          min={20}
          max={1000}
          step={10}
          value={minNoteMs}
          valueLabel={`${minNoteMs} ms`}
          onChange={(event) => setMinNoteMs(Number(event.target.value))}
        />
        <Button type="submit" variant="ai" disabled={busy || tempoInvalid}>
          <Icon name="sparkles" />
          Re-transcribe
        </Button>
      </form>
    </Panel>
  )
}
