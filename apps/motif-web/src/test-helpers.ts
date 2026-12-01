import { vi } from 'vitest'
import type { Asset, Job, ProjectDetail } from './api'

export const user = { sub: '1', email: 'me@example.com', name: 'Me' }

export interface Call {
  method: string
  url: string
  body: unknown
}

type Handler = (call: Call) => Response | undefined

/** Stubs `fetch` with ordered handlers; the first to return a Response wins, otherwise 404. */
export function stubFetch(...handlers: Handler[]) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const raw = init?.body
      const call: Call = {
        method: init?.method ?? 'GET',
        url,
        body: typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw,
      }
      calls.push(call)
      const response = handlers.map((handler) => handler(call)).find(Boolean)
      return Promise.resolve(response ?? new Response(null, { status: 404 }))
    }),
  )
  return calls
}

export const route =
  (method: string, url: string, respond: (call: Call) => Response): Handler =>
  (call) =>
    call.method === method && call.url === url ? respond(call) : undefined

export const signedIn = route('GET', '/api/me', () => Response.json(user))

export const capabilities = route('GET', '/api/capabilities', () =>
  Response.json({ max_upload_bytes: 1024, input_adapters: [], output_adapters: [], tools: [] }),
)

export function asset(overrides: Partial<Asset> & Pick<Asset, 'id'>): Asset {
  return {
    project_id: 'p1',
    kind: 'audio',
    source: 'capture',
    format: 'webm',
    filename: `${overrides.id}.webm`,
    size_bytes: 100,
    parent_id: null,
    metadata: {},
    created_at: '2026-12-01T10:00:00Z',
    ...overrides,
  }
}

export function job(overrides: Partial<Job> & Pick<Job, 'id'>): Job {
  return {
    project_id: 'p1',
    tool: 'audio_to_midi',
    status: 'succeeded',
    progress: 1,
    message: 'Done',
    input: { asset_id: 'a1', options: {} },
    output_asset_ids: [],
    error: null,
    duration_ms: 1200,
    cost_usd: 0,
    created_at: '2026-12-01T10:01:00Z',
    finished_at: '2026-12-01T10:01:02Z',
    ...overrides,
  }
}

export const original = asset({ id: 'a1' })
export const normalized = asset({
  id: 'a2',
  source: 'derived',
  format: 'wav',
  parent_id: 'a1',
  filename: 'melody.wav',
  metadata: { duration_s: 4, peaks: [0.1, 0.8, 0.4, 0.9] },
})
export const midi = asset({
  id: 'a3',
  kind: 'midi',
  source: 'derived',
  format: 'mid',
  filename: 'melody.mid',
  parent_id: 'a2',
  metadata: {
    tempo_bpm: 96,
    key: 'D minor',
    time_signature: '4/4',
    length_beats: 8,
    duration_s: 5,
    notes: [
      { id: 'n1', pitch: 62, start: 0, duration: 1, velocity: 90 },
      { id: 'n2', pitch: 65, start: 1, duration: 0.5, velocity: 80 },
    ],
  },
})

export const transcribed = job({ id: 'j1', output_asset_ids: ['a3'] })

export function detail(overrides: Partial<ProjectDetail> = {}): ProjectDetail {
  return {
    id: 'p1',
    name: 'Morning melody',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    assets: [original, normalized, midi],
    jobs: [transcribed],
    ...overrides,
  }
}

export class MockEventSource {
  static instances: MockEventSource[] = []
  onmessage: ((event: MessageEvent<string>) => void) | null = null
  onerror: (() => void) | null = null
  closed = false

  constructor(readonly url: string) {
    MockEventSource.instances.push(this)
  }

  close() {
    this.closed = true
  }

  emit(data: Job) {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(data) }))
  }
}

export class MockMediaRecorder {
  static supported = ['audio/mp4']
  static isTypeSupported = (type: string) => MockMediaRecorder.supported.includes(type)
  static last: MockMediaRecorder | null = null
  state: 'inactive' | 'recording' = 'inactive'
  mimeType: string
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onerror: (() => void) | null = null

  constructor(
    readonly stream: MediaStream,
    options?: { mimeType?: string },
  ) {
    this.mimeType = options?.mimeType ?? ''
    MockMediaRecorder.last = this
  }

  start() {
    this.state = 'recording'
  }

  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['audio-bytes'], { type: this.mimeType }) })
    this.onstop?.()
  }
}
