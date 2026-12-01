"""The job queue: the `job` table is the queue and workers claim rows atomically.

A conditional UPDATE (queued -> running) makes the claim safe on both SQLite and PostgreSQL
without extra infrastructure. Jobs are idempotent: an identical request reuses the existing
queued, running or succeeded job instead of repeating the work.
"""

import hashlib
import json
from datetime import timedelta
from typing import Any, cast

from sqlalchemy import CursorResult, func, select, update
from sqlalchemy.orm import Session

from cer10ai_motif_api.db import Job, utcnow

ACTIVE = ("queued", "running")
MAX_ATTEMPTS = 3


class TooManyJobsError(Exception):
    pass


def compute_input_hash(tool: str, tool_input: dict[str, Any]) -> str:
    canonical = json.dumps(
        {"tool": tool, "input": tool_input}, sort_keys=True, separators=(",", ":")
    )
    return hashlib.sha256(canonical.encode()).hexdigest()


def enqueue(
    session: Session,
    *,
    user_id: str,
    project_id: str,
    tool: str,
    tool_input: dict[str, Any],
    max_active: int,
) -> tuple[Job, bool]:
    """Returns (job, created). `created` is False when an identical job already exists."""
    digest = compute_input_hash(tool, tool_input)
    existing = session.scalars(
        select(Job)
        .where(
            Job.user_id == user_id,
            Job.input_hash == digest,
            Job.status.in_((*ACTIVE, "succeeded")),
        )
        .order_by(Job.created_at.desc())
        .limit(1)
    ).first()
    if existing:
        return existing, False

    active = session.scalar(
        select(func.count()).select_from(Job).where(Job.user_id == user_id, Job.status.in_(ACTIVE))
    )
    if (active or 0) >= max_active:
        raise TooManyJobsError
    job = Job(
        user_id=user_id,
        project_id=project_id,
        tool=tool,
        input=tool_input,
        input_hash=digest,
    )
    session.add(job)
    session.commit()
    return job, True


def claim_next(session: Session) -> Job | None:
    for _ in range(5):
        candidate = session.scalars(
            select(Job.id).where(Job.status == "queued").order_by(Job.created_at).limit(1)
        ).first()
        if candidate is None:
            return None
        now = utcnow()
        claimed = session.execute(
            update(Job)
            .where(Job.id == candidate, Job.status == "queued")
            .values(
                status="running",
                started_at=now,
                heartbeat_at=now,
                attempts=Job.attempts + 1,
                progress=0.0,
                message="Starting",
                error=None,
            )
        )
        session.commit()
        if cast(CursorResult[Any], claimed).rowcount == 1:
            return session.get(Job, candidate, populate_existing=True)
    return None


def report_progress(session: Session, job_id: str, progress: float, message: str) -> None:
    session.execute(
        update(Job)
        .where(Job.id == job_id, Job.status == "running")
        .values(progress=min(max(progress, 0.0), 1.0), message=message[:255], heartbeat_at=utcnow())
    )
    session.commit()


def succeed(session: Session, job_id: str, asset_ids: list[str], cost_usd: float = 0.0) -> None:
    job = session.get(Job, job_id, populate_existing=True)
    if job is None:
        return
    now = utcnow()
    job.status = "succeeded"
    job.progress = 1.0
    job.message = "Done"
    job.output = {"asset_ids": asset_ids}
    job.cost_usd = cost_usd
    job.finished_at = now
    job.duration_ms = _elapsed_ms(job, now)
    session.commit()


def fail(session: Session, job_id: str, error: str) -> None:
    job = session.get(Job, job_id, populate_existing=True)
    if job is None:
        return
    now = utcnow()
    job.status = "failed"
    job.error = error[:1000]
    job.message = "Failed"
    job.finished_at = now
    job.duration_ms = _elapsed_ms(job, now)
    session.commit()


def requeue_stale(session: Session, stale_seconds: int) -> int:
    """Queues jobs again whose worker stopped reporting; gives up after MAX_ATTEMPTS."""
    cutoff = utcnow() - timedelta(seconds=stale_seconds)
    stale = session.scalars(
        select(Job).where(Job.status == "running", Job.heartbeat_at < cutoff)
    ).all()
    for job in stale:
        if job.attempts >= MAX_ATTEMPTS:
            job.status = "failed"
            job.error = "The worker stopped before finishing this job"
            job.message = "Failed"
            job.finished_at = utcnow()
        else:
            job.status = "queued"
            job.message = "Queued again"
    session.commit()
    return len(stale)


def _elapsed_ms(job: Job, now: Any) -> int | None:
    if job.started_at is None:
        return None
    return int((now - job.started_at).total_seconds() * 1000)
