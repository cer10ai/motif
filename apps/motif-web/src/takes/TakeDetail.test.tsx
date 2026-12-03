import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectDetail } from '../api'
import {
  MockEventSource,
  asset,
  detail,
  job,
  midi,
  normalized,
  original,
  route,
  stubFetch,
  transcribed,
} from '../test-helpers'
import { TakeDetail } from './TakeDetail'

const project = (body: ProjectDetail) => route('GET', '/api/projects/p1', () => Response.json(body))

beforeEach(() => {
  window.location.hash = '#/takes/p1'
  MockEventSource.instances = []
  vi.stubGlobal('EventSource', MockEventSource)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('take detail', () => {
  it('shows the transcription labeled as AI, and downloads that can be dragged out', async () => {
    const wav = asset({
      id: 'a5',
      kind: 'audio',
      source: 'derived',
      format: 'wav',
      filename: 'melody-out.wav',
    })
    const wavJob = job({
      id: 'j5',
      tool: 'convert_audio',
      input: { asset_id: 'a2', options: { format: 'wav' } },
      output_asset_ids: ['a5'],
    })
    stubFetch(
      project(detail({ assets: [original, normalized, midi, wav], jobs: [wavJob, transcribed] })),
    )
    render(<TakeDetail projectId="p1" />)

    expect(await screen.findByRole('heading', { name: 'Morning melody' })).toBeInTheDocument()
    expect(screen.getByText('AI-transcribed')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /transcribed melody, 2 notes/i })).toBeInTheDocument()
    expect(screen.getByText(/96 BPM · D minor · 4\/4/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /recording waveform, 4 seconds/i })).toBeInTheDocument()
    expect(screen.getByLabelText('Original recording', { selector: 'audio' })).toHaveAttribute(
      'src',
      '/api/assets/a1/content',
    )
    expect(screen.getByText(/drag the midi or audio file/i)).toBeInTheDocument()

    const midiLink = screen.getByRole('link', { name: /download midi/i })
    expect(midiLink).toHaveAttribute('href', '/api/assets/a3/content?download=1')
    expect(midiLink).toHaveAttribute('download', 'melody.mid')
    expect(screen.getByRole('link', { name: /download audio \(wav\)/i })).toHaveAttribute(
      'href',
      '/api/assets/a5/content?download=1',
    )
    expect(screen.getByRole('button', { name: 'Prepare MP3' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Prepare PDF' })).toBeInTheDocument()

    const setData = vi.fn()
    fireEvent.dragStart(midiLink, { dataTransfer: { setData } })
    expect(setData).toHaveBeenCalledWith(
      'DownloadURL',
      `audio/midi:melody.mid:${window.location.origin}/api/assets/a3/content?download=1`,
    )
  })

  it('prepares an export job and turns it into a download when it finishes', async () => {
    const calls = stubFetch(
      route('POST', '/api/jobs', () =>
        Response.json(
          job({
            id: 'j7',
            tool: 'midi_to_score',
            status: 'running',
            progress: 0.2,
            message: 'Engraving',
            input: { asset_id: 'a3', options: { title: 'Morning melody' } },
          }),
          { status: 201 },
        ),
      ),
      project(detail()),
    )
    render(<TakeDetail projectId="p1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Prepare PDF' }))

    expect(calls.find((c) => c.url === '/api/jobs')?.body).toEqual({
      tool: 'midi_to_score',
      input: { asset_id: 'a3', options: { title: 'Morning melody' } },
    })
    expect(await screen.findAllByText(/engraving/i)).not.toHaveLength(0)

    const pdf = asset({
      id: 'a8',
      kind: 'score',
      source: 'derived',
      format: 'pdf',
      filename: 'm.pdf',
      metadata: { format: 'pdf' },
    })
    const xml = asset({
      id: 'a9',
      kind: 'score',
      source: 'derived',
      format: 'musicxml',
      filename: 'm.musicxml',
      metadata: { format: 'musicxml' },
    })
    const done = job({
      id: 'j7',
      tool: 'midi_to_score',
      input: { asset_id: 'a3', options: { title: 'Morning melody' } },
      output_asset_ids: ['a8', 'a9'],
    })
    stubFetch(
      project(
        detail({ assets: [original, normalized, midi, pdf, xml], jobs: [done, transcribed] }),
      ),
    )
    act(() => MockEventSource.instances[0]?.emit(done))

    expect(
      await screen.findByRole('link', { name: /download sheet music \(pdf\)/i }),
    ).toHaveAttribute('href', '/api/assets/a8/content?download=1')
    expect(screen.getByRole('link', { name: /download musicxml/i })).toBeInTheDocument()
  })

  it('follows a running job over SSE, closes the stream and shows the result', async () => {
    const running = job({
      id: 'j2',
      status: 'running',
      progress: 0.1,
      message: 'Starting',
      finished_at: null,
    })
    stubFetch(project(detail({ assets: [original], jobs: [running] })))
    const { unmount } = render(<TakeDetail projectId="p1" />)

    await screen.findByText(/starting/i)
    const stream = MockEventSource.instances[0]!
    expect(stream.url).toBe('/api/jobs/j2/events')

    act(() => stream.emit({ ...running, progress: 0.5, message: 'Detecting pitch' }))
    expect(await screen.findByText(/detecting pitch \(50%\)/i)).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /transcription progress/i })).toHaveValue(0.5)

    const done = { ...running, status: 'succeeded' as const, progress: 1, output_asset_ids: ['a3'] }
    stubFetch(project(detail({ assets: [original, normalized, midi], jobs: [done] })))
    act(() => stream.emit(done))
    expect(await screen.findByText('AI-transcribed')).toBeInTheDocument()
    expect(stream.closed).toBe(true)
    unmount()
  })

  it('closes the stream on unmount', async () => {
    const running = job({ id: 'j2', status: 'running', progress: 0.1, finished_at: null })
    stubFetch(project(detail({ assets: [original], jobs: [running] })))
    const { unmount } = render(<TakeDetail projectId="p1" />)
    await waitFor(() => expect(MockEventSource.instances).toHaveLength(1))
    unmount()
    expect(MockEventSource.instances[0]?.closed).toBe(true)
  })

  it('re-transcribes the original recording with the chosen options', async () => {
    const calls = stubFetch(
      route('POST', '/api/jobs', () =>
        Response.json(
          job({ id: 'j9', status: 'queued', progress: 0, message: '', finished_at: null }),
          {
            status: 201,
          },
        ),
      ),
      project(detail()),
    )
    render(<TakeDetail projectId="p1" />)
    await userEvent.selectOptions(await screen.findByLabelText('Quantization'), '1/8')
    await userEvent.type(screen.getByLabelText(/tempo override/i), '90')
    fireEvent.change(screen.getByLabelText('Minimum note length'), { target: { value: '120' } })
    await userEvent.click(screen.getByRole('button', { name: /re-transcribe/i }))

    await waitFor(() =>
      expect(calls.find((c) => c.url === '/api/jobs')?.body).toEqual({
        tool: 'audio_to_midi',
        input: { asset_id: 'a1', options: { quantize: '1/8', min_note_ms: 120, tempo_bpm: 90 } },
      }),
    )
    await waitFor(() =>
      expect(MockEventSource.instances.some((s) => s.url === '/api/jobs/j9/events')).toBe(true),
    )
    expect(screen.getByRole('button', { name: /re-transcribe/i })).toBeDisabled()
  })

  it('confirms before deleting a take and returns to the list', async () => {
    const calls = stubFetch(
      route('DELETE', '/api/projects/p1', () => new Response(null, { status: 204 })),
      project(detail()),
    )
    render(<TakeDetail projectId="p1" />)
    await userEvent.click(await screen.findByRole('button', { name: /delete take/i }))

    const dialog = screen.getByRole('dialog', { name: /delete this take/i })
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(window.location.hash).toBe('#/'))
    expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/projects/p1')).toBe(true)
  })
})
