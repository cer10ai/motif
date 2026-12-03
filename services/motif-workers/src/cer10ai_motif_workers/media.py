import logging
import subprocess
from collections.abc import Callable, Sequence
from pathlib import Path

from .errors import ToolError

logger = logging.getLogger(__name__)

ProgressCallback = Callable[[float, str], None]

FFMPEG_TIMEOUT_S = 180
MAX_INPUT_BYTES = 250 * 1024 * 1024


def report(progress: ProgressCallback | None, fraction: float, message: str) -> None:
    if progress is not None:
        progress(min(1.0, max(0.0, fraction)), message)


def check_input_file(src: Path, max_bytes: int = MAX_INPUT_BYTES) -> Path:
    if not src.is_file():
        raise ToolError("Input file not found.")
    size = src.stat().st_size
    if size == 0:
        raise ToolError("Input file is empty.")
    if size > max_bytes:
        raise ToolError("Input file is too large.")
    return src.resolve()


def _run(args: Sequence[str], timeout_s: float, what: str) -> subprocess.CompletedProcess[str]:
    try:
        proc = subprocess.run(  # noqa: S603 - fixed binary, list args, no shell
            list(args),
            capture_output=True,
            text=True,
            errors="replace",
            timeout=timeout_s,
            check=False,
            stdin=subprocess.DEVNULL,
        )
    except subprocess.TimeoutExpired:
        raise ToolError(f"{what} took too long.") from None
    except FileNotFoundError:
        raise ToolError(f"{what} is unavailable on this server.") from None
    if proc.returncode != 0:
        logger.warning("%s failed (%s): %s", args[0], proc.returncode, proc.stderr[-2000:])
        raise ToolError(f"{what} failed: the file may be corrupted or not audio.")
    return proc


def run_ffmpeg(args: Sequence[str], timeout_s: float = FFMPEG_TIMEOUT_S) -> None:
    """Run ffmpeg on untrusted input; `args` are only the options after the global flags."""
    _run(
        [
            "ffmpeg",
            "-nostdin",
            "-hide_banner",
            "-loglevel",
            "error",
            "-protocol_whitelist",
            "file",
            "-y",
            *args,
        ],
        timeout_s,
        "Audio conversion",
    )


def probe_duration(path: Path, timeout_s: float = 30) -> float:
    proc = _run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        timeout_s,
        "Reading audio duration",
    )
    try:
        return max(0.0, float(proc.stdout.strip()))
    except ValueError:
        raise ToolError("Could not read the audio duration.") from None
