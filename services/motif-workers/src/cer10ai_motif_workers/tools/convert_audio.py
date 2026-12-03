from pathlib import Path

from ..media import ProgressCallback, check_input_file, probe_duration, report, run_ffmpeg
from ..models import ConvertOptions, ConvertResult

_CODEC_ARGS = {
    "wav": ["-ar", "44100", "-c:a", "pcm_s16le"],
    "mp3": ["-c:a", "libmp3lame", "-q:a", "2"],
}


def convert_audio(
    src: Path,
    out_dir: Path,
    options: ConvertOptions,
    progress: ProgressCallback | None = None,
) -> ConvertResult:
    out_dir.mkdir(parents=True, exist_ok=True)
    report(progress, 0.0, f"Converting to {options.format}")
    dest = out_dir / f"audio.{options.format}"
    run_ffmpeg(["-i", str(check_input_file(src)), "-vn", *_CODEC_ARGS[options.format], str(dest)])
    report(progress, 0.9, "Reading duration")
    duration_s = probe_duration(dest)
    report(progress, 1.0, "Done")
    return ConvertResult(path=dest, format=options.format, duration_s=round(duration_s, 3))
