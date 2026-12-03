"""Claims queued jobs and runs them: input Asset -> tool -> derived Assets, recorded on the job."""

import hashlib
import logging
import shutil
import tempfile
import threading
import time
from pathlib import Path

from cer10ai_motif_api import jobs as queue
from cer10ai_motif_api.db import Asset, Database, Job, new_id, utcnow
from cer10ai_motif_api.storage import FileStorage, safe_filename, storage_key
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .errors import ToolError
from .handlers import HANDLERS, Handler, Output

log = logging.getLogger("cer10ai_motif_workers")

HEARTBEAT_SECONDS = 20
POLL_SECONDS = 1.0
STALE_CHECK_SECONDS = 60


class Runner:
    def __init__(
        self,
        database: Database,
        storage: FileStorage,
        handlers: dict[str, Handler] | None = None,
        stale_seconds: int = 15 * 60,
    ) -> None:
        self.database = database
        self.storage = storage
        self.handlers = handlers if handlers is not None else HANDLERS
        self.stale_seconds = stale_seconds
        self.current_job_id: str | None = None

    def run_once(self) -> bool:
        """Runs the oldest queued job. Returns False when the queue is empty."""
        with self.database.session() as session:
            job = queue.claim_next(session)
        if job is None:
            return False
        self.current_job_id = job.id
        try:
            self._execute(job)
        finally:
            self.current_job_id = None
        return True

    def requeue_stale(self) -> int:
        with self.database.session() as session:
            return queue.requeue_stale(session, self.stale_seconds)

    def touch_current_job(self) -> None:
        job_id = self.current_job_id
        if job_id is None:
            return
        with self.database.session() as session:
            session.execute(
                update(Job)
                .where(Job.id == job_id, Job.status == "running")
                .values(heartbeat_at=utcnow())
            )
            session.commit()

    def _fail(self, job_id: str, message: str) -> None:
        with self.database.session() as session:
            queue.fail(session, job_id, message)

    def _execute(self, job: Job) -> None:
        handler = self.handlers.get(job.tool)
        if handler is None:
            self._fail(job.id, f"Unknown tool: {job.tool}")
            return
        started = time.monotonic()
        try:
            with tempfile.TemporaryDirectory(prefix="motif-job-") as tmp:
                self._run(job, handler, Path(tmp))
        except ToolError as exc:
            log.info("job %s (%s) failed: %s", job.id, job.tool, exc.message)
            self._fail(job.id, exc.message)
            return
        except Exception:
            log.exception("job %s (%s) crashed", job.id, job.tool)
            self._fail(job.id, "Unexpected error while processing the file")
            return
        log.info("job %s (%s) done in %.1fs", job.id, job.tool, time.monotonic() - started)

    def _run(self, job: Job, handler: Handler, tmp: Path) -> None:
        with self.database.session() as session:
            source = session.scalars(
                select(Asset).where(Asset.id == job.input["asset_id"], Asset.user_id == job.user_id)
            ).first()
            if source is None:
                raise ToolError("The input file no longer exists")
            src_path = self.storage.path(source.storage_key)
            if not src_path.is_file():
                raise ToolError("The input file no longer exists")

            in_dir, out_dir = tmp / "in", tmp / "out"
            in_dir.mkdir()
            out_dir.mkdir()
            local_input = in_dir / f"input.{source.format}"
            shutil.copyfile(src_path, local_input)

            def progress(value: float, message: str) -> None:
                with self.database.session() as inner:
                    queue.report_progress(inner, job.id, value, message)

            stem = Path(source.filename).stem or "take"
            outputs = handler(local_input, out_dir, job.input.get("options", {}), stem, progress)
            asset_ids = self._store(session, job, source, outputs)
            queue.succeed(session, job.id, asset_ids)

    def _store(self, session: Session, job: Job, source: Asset, outputs: list[Output]) -> list[str]:
        ids: list[str] = []
        for output in outputs:
            digest = hashlib.sha256(output.path.read_bytes()).hexdigest()
            twin = session.scalars(
                select(Asset).where(
                    Asset.project_id == job.project_id,
                    Asset.parent_id == source.id,
                    Asset.sha256 == digest,
                    Asset.kind == output.kind,
                )
            ).first()
            if twin is not None:
                # The same bytes were already derived from this input (for example the
                # normalized WAV when re-transcribing), so reuse that Asset.
                ids.append(twin.id)
                continue
            asset_id = new_id()
            filename = safe_filename(output.filename, output.path.name)
            key = storage_key(job.user_id, job.project_id, asset_id, filename)
            size, _ = self.storage.put_file(key, output.path)
            session.add(
                Asset(
                    id=asset_id,
                    user_id=job.user_id,
                    project_id=job.project_id,
                    kind=output.kind,
                    source="derived",
                    format=output.format,
                    filename=filename,
                    storage_key=key,
                    size_bytes=size,
                    sha256=digest,
                    parent_id=source.id,
                    meta=output.meta,
                )
            )
            ids.append(asset_id)
        return ids


class Heartbeat(threading.Thread):
    """Keeps the health file and the running job's heartbeat fresh during long tool calls."""

    def __init__(self, runner: Runner, health_file: Path) -> None:
        super().__init__(daemon=True, name="heartbeat")
        self.runner = runner
        self.health_file = health_file
        self.stopping = threading.Event()

    def run(self) -> None:
        while not self.stopping.is_set():
            self.health_file.touch()
            try:
                self.runner.touch_current_job()
            except Exception:
                log.exception("heartbeat failed")
            self.stopping.wait(HEARTBEAT_SECONDS)
