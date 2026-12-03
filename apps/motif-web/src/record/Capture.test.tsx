import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import {
  MockMediaRecorder,
  capabilities,
  route,
  signedIn,
  stubFetch,
  type Call,
} from '../test-helpers'

const created = {
  project: { id: 'p9', name: 'recording', created_at: '', updated_at: '' },
  asset: {},
  job: null,
}

const track = { stop: vi.fn() }
const wakeLock = { release: vi.fn(() => Promise.resolve()), released: false }
const requestWakeLock = vi.fn(() => Promise.resolve(wakeLock))
const getUserMedia = vi.fn(() => Promise.resolve({ getTracks: () => [track] }))
const revokeObjectURL = vi.fn()

function stubRecordingApis() {
  vi.stubGlobal('MediaRecorder', MockMediaRecorder)
  vi.stubGlobal(
    'AudioContext',
    class {
      resume = () => Promise.resolve()
      close = () => Promise.resolve()
      createMediaStreamSource = () => ({ connect: vi.fn() })
      createAnalyser = () => ({
        fftSize: 0,
        getByteTimeDomainData: (samples: Uint8Array) => samples.fill(192),
      })
    },
  )
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 1),
  )
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  Object.defineProperty(navigator, 'wakeLock', {
    value: { request: requestWakeLock },
    configurable: true,
  })
}

beforeEach(() => {
  window.location.hash = ''
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:recording'), revokeObjectURL })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  Reflect.deleteProperty(navigator, 'mediaDevices')
  Reflect.deleteProperty(navigator, 'wakeLock')
})

const uploads = (calls: Call[]) => calls.filter((c) => c.url === '/api/uploads')
const emptyList = route('GET', '/api/projects', () => Response.json([]))

describe('capture', () => {
  it('hides the record button and offers upload when recording is unsupported', async () => {
    stubFetch(signedIn, emptyList)
    render(<App />)
    expect(await screen.findByText(/recording is not available/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /record a melody/i })).toBeNull()
    const picker = screen.getByLabelText(/choose an audio file/i)
    expect(picker.getAttribute('accept')).not.toMatch(/\.mid/)
    expect(screen.getByRole('button', { name: /upload a file/i })).toBeInTheDocument()
  })

  it('records, reviews and uploads a take, then opens it', async () => {
    stubRecordingApis()
    const calls = stubFetch(
      signedIn,
      emptyList,
      capabilities,
      route('POST', '/api/uploads', () => Response.json(created, { status: 201 })),
    )
    render(<App />)

    await userEvent.click(await screen.findByRole('button', { name: /record a melody/i }))
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
    expect(await screen.findByRole('meter', { name: /input level/i })).toHaveAttribute(
      'aria-valuenow',
      '0.5',
    )
    expect(screen.getByText(/keep the screen on while recording/i)).toBeInTheDocument()
    expect(requestWakeLock).toHaveBeenCalledWith('screen')
    expect(MockMediaRecorder.last?.mimeType).toBe('audio/mp4')

    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(track.stop).toHaveBeenCalled()
    await waitFor(() => expect(wakeLock.release).toHaveBeenCalled())
    expect(screen.getByLabelText('Your recording')).toHaveAttribute('src', 'blob:recording')

    await userEvent.click(screen.getByRole('button', { name: 'Transcribe' }))
    await waitFor(() => expect(window.location.hash).toBe('#/takes/p9'))

    const form = uploads(calls)[0]?.body as FormData
    expect((form.get('file') as File).name).toMatch(/^recording-.*\.m4a$/)
    expect(form.get('source')).toBe('capture')
  })

  it('keeps the recording when the upload fails so it can be retried', async () => {
    stubRecordingApis()
    let attempts = 0
    const calls = stubFetch(
      signedIn,
      emptyList,
      route('POST', '/api/uploads', () =>
        ++attempts === 1
          ? new Response(null, { status: 429 })
          : Response.json(created, { status: 201 }),
      ),
    )
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /record a melody/i }))
    await userEvent.click(await screen.findByRole('button', { name: 'Stop' }))
    await userEvent.click(screen.getByRole('button', { name: 'Transcribe' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/try again shortly/i)
    expect(screen.getByLabelText('Your recording')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Transcribe' }))
    await waitFor(() => expect(window.location.hash).toBe('#/takes/p9'))
    expect(uploads(calls)).toHaveLength(2)
    expect((uploads(calls)[1]?.body as FormData).get('file')).toBeInstanceOf(Blob)
  })

  it('releases the microphone and object URL on unmount', async () => {
    stubRecordingApis()
    stubFetch(signedIn, emptyList)
    const { unmount } = render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /record a melody/i }))
    await userEvent.click(await screen.findByRole('button', { name: 'Stop' }))
    await screen.findByLabelText('Your recording')
    unmount()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:recording')
  })

  it('stops the tracks when unmounted mid-recording', async () => {
    stubRecordingApis()
    stubFetch(signedIn, emptyList)
    const { unmount } = render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /record a melody/i }))
    await screen.findByRole('button', { name: 'Stop' })
    unmount()
    expect(track.stop).toHaveBeenCalled()
    expect(wakeLock.release).toHaveBeenCalled()
  })

  it('shows a clear message when the microphone is blocked', async () => {
    stubRecordingApis()
    getUserMedia.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'))
    stubFetch(signedIn, emptyList)
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /record a melody/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/microphone access was blocked/i)
  })
})

describe('file upload', () => {
  it('rejects files over the server limit before uploading', async () => {
    const calls = stubFetch(signedIn, emptyList, capabilities)
    render(<App />)
    await screen.findByRole('button', { name: /upload a file/i })
    await waitFor(() => expect(calls.some((c) => c.url === '/api/capabilities')).toBe(true))
    await userEvent.upload(
      screen.getByLabelText(/choose an audio file/i),
      new File([new Uint8Array(2048)], 'big.wav', { type: 'audio/wav' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(/too large/i)
    expect(uploads(calls)).toHaveLength(0)
  })

  it('uploads a picked file as source=upload and maps 415 to a friendly message', async () => {
    const calls = stubFetch(
      signedIn,
      emptyList,
      route('POST', '/api/uploads', () => new Response(null, { status: 415 })),
    )
    render(<App />)
    const picker = await screen.findByLabelText(/choose an audio file/i)
    await userEvent.upload(picker, new File(['x'], 'song.mp3', { type: 'audio/mpeg' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/not supported/i)
    const form = uploads(calls)[0]?.body as FormData
    expect(form.get('source')).toBe('upload')
    expect((form.get('file') as File).name).toBe('song.mp3')
  })

  it('returns to sign in when the session has expired', async () => {
    stubFetch(
      signedIn,
      emptyList,
      route('POST', '/api/uploads', () => new Response(null, { status: 401 })),
    )
    render(<App />)
    const picker = await screen.findByLabelText(/choose an audio file/i)
    await userEvent.upload(picker, new File(['x'], 'song.mp3', { type: 'audio/mpeg' }))
    expect(await screen.findByRole('link', { name: /sign in/i })).toBeInTheDocument()
    expect(screen.queryByLabelText(/choose an audio file/i)).toBeNull()
  })
})
