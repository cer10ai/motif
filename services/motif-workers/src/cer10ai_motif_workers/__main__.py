import logging
import signal
import tempfile
import time
from pathlib import Path
from types import FrameType

from cer10ai_motif_api.db import Database
from cer10ai_motif_api.settings import get_settings
from cer10ai_motif_api.storage import FileStorage

from .runner import POLL_SECONDS, STALE_CHECK_SECONDS, Heartbeat, Runner


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    settings = get_settings()
    runner = Runner(
        Database(settings.database_url),
        FileStorage(settings.storage_path),
        stale_seconds=settings.job_stale_seconds,
    )
    heartbeat = Heartbeat(runner, Path(tempfile.gettempdir()) / "worker-alive")
    heartbeat.start()

    stopping = False

    def stop(_signum: int, _frame: FrameType | None) -> None:
        nonlocal stopping
        stopping = True

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)

    last_stale_check = 0.0
    while not stopping:
        if time.monotonic() - last_stale_check > STALE_CHECK_SECONDS:
            runner.requeue_stale()
            last_stale_check = time.monotonic()
        if not runner.run_once():
            time.sleep(POLL_SECONDS)
    heartbeat.stopping.set()


if __name__ == "__main__":
    main()
