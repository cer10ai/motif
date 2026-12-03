import type { Job } from '../api'

export function JobProgress({ job, label }: { job: Job; label: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, job.progress)) * 100)
  return (
    <div className="takes-progress" role="status">
      <progress max={1} value={job.progress} aria-label={label} />
      <span>
        {job.message || (job.status === 'queued' ? 'Waiting to start…' : 'Working…')} ({percent}%)
      </span>
    </div>
  )
}
