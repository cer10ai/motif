import { useEffect, useRef } from 'react'
import type { Job } from '../api'
import { isTerminal, watchJob } from './watchJob'

/** Subscribes to every unfinished job in `jobs` and reports each update; cleans up on unmount. */
export function useJobs(jobs: readonly Job[], onUpdate: (job: Job) => void) {
  const callback = useRef(onUpdate)
  useEffect(() => {
    callback.current = onUpdate
  })

  const activeIds = jobs
    .filter((job) => !isTerminal(job))
    .map((job) => job.id)
    .sort()
    .join(',')

  useEffect(() => {
    if (!activeIds) return
    const stops = activeIds.split(',').map((id) => watchJob(id, (job) => callback.current(job)))
    return () => stops.forEach((stop) => stop())
  }, [activeIds])
}
