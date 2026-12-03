"""Adapts the pure tools to Assets: a handler maps one input file to output files and metadata."""

from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .models import ConvertOptions, ScoreOptions, TranscribeOptions
from .tools import audio_to_midi, convert_audio, midi_to_score

Progress = Callable[[float, str], None]


@dataclass(frozen=True)
class Output:
    path: Path
    kind: str
    format: str
    filename: str
    meta: dict[str, Any] = field(default_factory=dict[str, Any])


Handler = Callable[[Path, Path, dict[str, Any], str, Progress], list[Output]]


def handle_audio_to_midi(
    src: Path, out_dir: Path, options: dict[str, Any], stem: str, progress: Progress
) -> list[Output]:
    result = audio_to_midi(src, out_dir, TranscribeOptions.model_validate(options), progress)
    return [
        Output(
            result.midi_path,
            "midi",
            "mid",
            f"{stem}.mid",
            {
                "tempo_bpm": result.tempo_bpm,
                "key": result.key,
                "time_signature": result.time_signature,
                "length_beats": result.length_beats,
                "duration_s": result.duration_s,
                "notes": [note.model_dump() for note in result.notes],
            },
        ),
        Output(
            result.normalized_path,
            "audio",
            "wav",
            f"{stem}-normalized.wav",
            {"duration_s": result.duration_s, "peaks": result.peaks},
        ),
    ]


def handle_midi_to_score(
    src: Path, out_dir: Path, options: dict[str, Any], stem: str, progress: Progress
) -> list[Output]:
    result = midi_to_score(src, out_dir, ScoreOptions.model_validate(options), progress)
    return [
        Output(
            result.pdf_path, "score", "pdf", f"{stem}.pdf", {"format": "pdf", "pages": result.pages}
        ),
        Output(
            result.musicxml_path, "score", "musicxml", f"{stem}.musicxml", {"format": "musicxml"}
        ),
    ]


def handle_convert_audio(
    src: Path, out_dir: Path, options: dict[str, Any], stem: str, progress: Progress
) -> list[Output]:
    result = convert_audio(src, out_dir, ConvertOptions.model_validate(options), progress)
    return [
        Output(
            result.path,
            "audio",
            result.format,
            f"{stem}.{result.format}",
            {"duration_s": result.duration_s},
        )
    ]


HANDLERS: dict[str, Handler] = {
    "audio_to_midi": handle_audio_to_midi,
    "midi_to_score": handle_midi_to_score,
    "convert_audio": handle_convert_audio,
}
