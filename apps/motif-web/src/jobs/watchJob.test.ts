import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MockEventSource, job, route, stubFetch } from '../test-helpers'
import { watchJob } from './watchJob'

beforeEach(() => {
  vi.useFakeTimers()
  MockEventSource.instances = []
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('watchJob', () => {
  it('polls every 1.5 s without EventSource and stops at a terminal status', async () => {
    vi.stubGlobal('EventSource', undefined)
    let polls = 0
    stubFetch(
      route('GET', '/api/jobs/j1', () =>
        Response.json(job({ id: 'j1', status: ++polls < 2 ? 'running' : 'succeeded' })),
      ),
    )
    const seen: string[] = []
    watchJob('j1', (j) => seen.push(j.status))

    await vi.advanceTimersByTimeAsync(1500)
    await vi.advanceTimersByTimeAsync(1500)
    await vi.advanceTimersByTimeAsync(6000)
    expect(seen).toEqual(['running', 'succeeded'])
    expect(polls).toBe(2)
  })

  it('falls back to polling when the event stream errors', async () => {
    vi.stubGlobal('EventSource', MockEventSource)
    const calls = stubFetch(route('GET', '/api/jobs/j1', () => Response.json(job({ id: 'j1' }))))
    const onJob = vi.fn()
    watchJob('j1', onJob)

    MockEventSource.instances[0]?.onerror?.()
    expect(MockEventSource.instances[0]?.closed).toBe(true)
    await vi.advanceTimersByTimeAsync(1500)
    expect(calls).toHaveLength(1)
    expect(onJob).toHaveBeenCalledTimes(1)
  })
})
