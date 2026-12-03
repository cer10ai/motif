import { getJob, jobEventsUrl, type Job } from '../api'

export const isTerminal = (job: Job) => job.status === 'succeeded' || job.status === 'failed'

const POLL_MS = 1500

/**
 * Streams a job's updates (SSE; each message is the full Job JSON) and falls back to polling when
 * EventSource is unavailable or errors. Stops itself after a terminal status. Returns a cancel function.
 */
export function watchJob(id: string, onJob: (job: Job) => void): () => void {
  let closed = false
  let source: EventSource | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function stop() {
    closed = true
    source?.close()
    source = null
    clearTimeout(timer)
  }

  function deliver(job: Job) {
    if (closed) return
    onJob(job)
    if (isTerminal(job)) stop()
  }

  function poll() {
    if (closed) return
    timer = setTimeout(async () => {
      try {
        deliver(await getJob(id))
      } catch {
        // Keep polling through transient failures.
      }
      poll()
    }, POLL_MS)
  }

  if (typeof EventSource === 'undefined') {
    poll()
  } else {
    const stream = new EventSource(jobEventsUrl(id))
    source = stream
    stream.onmessage = (event: MessageEvent<string>) => {
      try {
        deliver(JSON.parse(event.data) as Job)
      } catch {
        // Ignore malformed messages; the next one carries the full state anyway.
      }
    }
    stream.onerror = () => {
      stream.close()
      if (source === stream) {
        source = null
        poll()
      }
    }
  }

  return stop
}
