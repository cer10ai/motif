import {
  Button,
  Checkbox,
  Dialog,
  Icon,
  Logo,
  Panel,
  ProvenanceBadge,
  Select,
  Slider,
  Switch,
  TextField,
  ThemeToggle,
  iconPaths,
  type IconName,
} from '@cer10ai/spectrum'
import { AudioMeter, PianoRoll, Transport, Waveform, type PianoRollNote } from '@cer10ai/motif-ui'
import { useState } from 'react'
import { SEMANTIC_GROUPS, group, type TokenMap } from './tokens'

type Props = { dark: TokenMap; light: TokenMap; motif: TokenMap }

function Swatch({ cssVar }: { cssVar: string }) {
  return <span className="swatch" style={{ background: `var(${cssVar})` }} aria-hidden="true" />
}

function Scales({ tokens }: { tokens: TokenMap }) {
  const scales = new Map<string, [string, string][]>()
  for (const [path, token] of group(tokens, 'color.')) {
    const [, name, step] = path.split('.')
    scales.set(name, [...(scales.get(name) ?? []), [step, token.cssVar!]])
  }
  return (
    <section aria-labelledby="scales">
      <h2 id="scales">Color scales</h2>
      {[...scales].map(([name, steps]) => (
        <div key={name} className="scale">
          <h3>{name}</h3>
          <ol>
            {steps.map(([step, cssVar]) => (
              <li key={step}>
                <Swatch cssVar={cssVar} />
                <span className="c10-data">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  )
}

function Semantic({ dark, light }: { dark: TokenMap; light: TokenMap }) {
  return (
    <section aria-labelledby="semantic">
      <h2 id="semantic">Semantic colors</h2>
      <p className="muted">Swatches follow the active theme; the columns show what each theme references.</p>
      {SEMANTIC_GROUPS.map((name) => (
        <table key={name}>
          <caption>{name}</caption>
          <thead>
            <tr>
              <th scope="col">Token</th>
              <th scope="col">Dark</th>
              <th scope="col">Light</th>
            </tr>
          </thead>
          <tbody>
            {group(dark, `${name}.`).concat(group(dark, name).filter(([p]) => p === name)).map(([path, token]) => (
              <tr key={path}>
                <td>
                  <Swatch cssVar={token.cssVar!} />
                  <code>{token.cssVar}</code>
                </td>
                <td className="c10-data">{token.reference ?? token.value}</td>
                <td className="c10-data">{light[path]?.reference ?? light[path]?.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </section>
  )
}

function Typography({ tokens }: { tokens: TokenMap }) {
  return (
    <section aria-labelledby="typography">
      <h2 id="typography">Typography</h2>
      {(['display', 'body', 'mono'] as const).map((family) => (
        <p key={family} style={{ fontFamily: `var(--c10-font-${family})` }}>
          <span className="c10-data">font.{family}</span> — Human creativity. Amplified by intelligence.
        </p>
      ))}
      {group(tokens, 'font-size.').map(([path, token]) => (
        <p key={path} className="sample" style={{ fontSize: `var(${token.cssVar})` }}>
          <span className="c10-data">{path} · {token.value}</span> Explore. Discover. Create.
        </p>
      ))}
    </section>
  )
}

function Dimensions({ tokens }: { tokens: TokenMap }) {
  return (
    <section aria-labelledby="dimensions">
      <h2 id="dimensions">Spacing, radius and motion</h2>
      <div className="bars">
        {group(tokens, 'space.').map(([path, token]) => (
          <div key={path}>
            <span className="c10-data">{path} · {token.value}</span>
            <span className="bar" style={{ inlineSize: `var(${token.cssVar})` }} />
          </div>
        ))}
      </div>
      <ul className="radii">
        {group(tokens, 'radius.').map(([path, token]) => (
          <li key={path}>
            <span className="radius" style={{ borderRadius: `var(${token.cssVar})` }} />
            <span className="c10-data">{path} · {token.value}</span>
          </li>
        ))}
      </ul>
      <table>
        <caption>Motion</caption>
        <tbody>
          {group(tokens, 'duration.').map(([path, token]) => (
            <tr key={path}>
              <td><code>{token.cssVar}</code></td>
              <td className="c10-data">{token.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function MotifTokens({ tokens }: { tokens: TokenMap }) {
  const colors = group(tokens, 'motif.').filter(([, token]) => token.type === 'color')
  return (
    <section aria-labelledby="motif" data-product="motif">
      <h2 id="motif">Motif product tokens</h2>
      <p className="muted">Scoped by <code>data-product=&quot;motif&quot;</code>; the accent switches to teal.</p>
      <ul className="chips">
        {colors.map(([path, token]) => (
          <li key={path}>
            <Swatch cssVar={token.cssVar!} />
            <code>{path}</code>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Icons() {
  return (
    <section aria-labelledby="icons">
      <h2 id="icons">Icons</h2>
      <p className="muted">Outlined, 24px grid, 2px round stroke. Decorative by default; pass <code>label</code> when an icon stands alone.</p>
      <ul className="icons">
        {(Object.keys(iconPaths) as IconName[]).map((name) => (
          <li key={name}>
            <Icon name={name} size="lg" />
            <code>{name}</code>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Forms() {
  const [open, setOpen] = useState(false)
  return (
    <section aria-labelledby="forms">
      <h2 id="forms">Inputs and dialogs</h2>
      <div className="form">
        <TextField label="Title" hint="Shown in your library" placeholder="Untitled melody" />
        <TextField label="Tempo" defaultValue="300" error="Enter a number from 40 to 240" />
        <Select label="Key" defaultValue="a">
          <option value="a">A minor</option>
          <option value="c">C major</option>
        </Select>
        <Slider label="Swing" min={0} max={100} defaultValue={25} valueLabel="25%" />
        <Checkbox label="Quantize on import" />
        <Switch label="Metronome" hint="Plays during recording" />
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Open dialog
        </Button>
      </div>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Delete this take?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => setOpen(false)}>Delete</Button>
          </>
        }
      >
        <p>The recording and its transcription are removed. This cannot be undone.</p>
      </Dialog>
    </section>
  )
}

const demoNotes: PianoRollNote[] = [
  { id: 'n1', pitch: 60, start: 0, duration: 1 },
  { id: 'n2', pitch: 64, start: 1, duration: 1, velocity: 80 },
  { id: 'n3', pitch: 67, start: 2, duration: 2 },
  { id: 'n4', pitch: 72, start: 4, duration: 1.5, source: 'ai' },
  { id: 'n5', pitch: 69, start: 5.5, duration: 0.5 },
]

function Roll() {
  const [notes, setNotes] = useState(demoNotes)
  const [selected, setSelected] = useState<string | null>(null)
  return (
    <PianoRoll
      label="Example melody"
      notes={notes}
      lengthBeats={8}
      lowPitch={55}
      highPitch={76}
      selectedId={selected}
      playhead={3}
      onSelect={setSelected}
      onNoteChange={(next) => setNotes((all) => all.map((n) => (n.id === next.id ? next : n)))}
      onNoteDelete={(id) => setNotes((all) => all.filter((n) => n.id !== id))}
    />
  )
}

function Components() {
  const [playing, setPlaying] = useState(false)
  const peaks = Array.from({ length: 96 }, (_, i) => Math.abs(Math.sin(i / 7)) * (0.35 + 0.6 * Math.abs(Math.sin(i / 23))))
  return (
    <section aria-labelledby="components">
      <h2 id="components">Components</h2>
      <div className="row">
        {(['primary', 'secondary', 'ghost', 'ai', 'danger'] as const).map((variant) => (
          <Button key={variant} variant={variant}>{variant}</Button>
        ))}
        <ProvenanceBadge source="human" />
        <ProvenanceBadge source="ai" />
      </div>
      <Panel elevated>Panels group related content on the surface color.</Panel>
      <div data-product="motif" className="motif-demo">
        <Transport
          playing={playing}
          position="00:12.4"
          onPlay={() => setPlaying((value) => !value)}
          onStop={() => setPlaying(false)}
        />
        <div className="row">
          <Waveform peaks={peaks} playhead={0.4} label="Example waveform" />
          <AudioMeter level={0.8} label="Example level" />
        </div>
        <Roll />
      </div>
    </section>
  )
}

export function DesignReference({ dark, light, motif }: Props) {
  return (
    <>
      <header className="site-header">
        <Logo />
        <ThemeToggle />
      </header>
      <main>
        <h1>Spectrum</h1>
        <p className="muted">
          Design tokens (W3C DTCG, built with Style Dictionary) and components shared by every cer10 app.
        </p>
        <Scales tokens={dark} />
        <Semantic dark={dark} light={light} />
        <Typography tokens={dark} />
        <Dimensions tokens={dark} />
        <MotifTokens tokens={motif} />
        <Icons />
        <Forms />
        <Components />
      </main>
    </>
  )
}
