"""Input and output adapters, registered by id and enabled in configuration (ADR-006).

Core code resolves adapters from the registries below using ids from `Settings`; it never imports
a specific adapter. A new source or target is a class plus one registry entry.
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from fastapi.responses import FileResponse, Response

from cer10ai_motif_api.db import Asset
from cer10ai_motif_api.settings import Settings


class AdapterError(Exception):
    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


@dataclass(frozen=True)
class IngestSpec:
    kind: str
    format: str


# Extension -> (kind, format). Only audio is ingested in M2; MIDI/score inputs arrive with later
# milestones.
_AUDIO = {
    ".wav": "wav",
    ".mp3": "mp3",
    ".m4a": "m4a",
    ".mp4": "mp4",
    ".aac": "aac",
    ".webm": "webm",
    ".ogg": "ogg",
    ".oga": "ogg",
}


def _sniff(head: bytes, fmt: str) -> bool:
    """Cheap magic-number check so obvious non-audio is rejected before it reaches a worker."""
    match fmt:
        case "wav":
            return head[:4] == b"RIFF"
        case "mp3":
            return head[:3] == b"ID3" or (
                len(head) > 1 and head[0] == 0xFF and head[1] & 0xE0 == 0xE0
            )
        case "m4a" | "mp4":
            return head[4:8] == b"ftyp"
        case "aac":
            return len(head) > 1 and head[0] == 0xFF and head[1] & 0xF0 == 0xF0
        case "webm":
            return head[:4] == b"\x1a\x45\xdf\xa3"
        case "ogg":
            return head[:4] == b"OggS"
    return False


class InputAdapter(Protocol):
    id: str

    def classify(self, filename: str, head: bytes) -> IngestSpec:
        """Returns the Asset kind and format for an incoming file, or raises AdapterError."""
        ...


class _AudioFileAdapter:
    """Shared by `upload` and `capture`: both ingest audio files, they differ in provenance."""

    id: str

    def classify(self, filename: str, head: bytes) -> IngestSpec:
        fmt = _AUDIO.get(Path(filename).suffix.lower())
        if fmt is None:
            raise AdapterError(415, "Unsupported file type")
        if not _sniff(head, fmt):
            raise AdapterError(415, "The file does not look like valid audio")
        return IngestSpec(kind="audio", format=fmt)


class UploadAdapter(_AudioFileAdapter):
    id = "upload"


class CaptureAdapter(_AudioFileAdapter):
    """Browser recordings (MediaRecorder containers, re-encoded by the workers)."""

    id = "capture"


class OutputAdapter(Protocol):
    id: str

    def deliver(self, asset: Asset, path: Path, media_type: str, attachment: bool) -> Response: ...


class DownloadAdapter:
    id = "download"

    def deliver(self, asset: Asset, path: Path, media_type: str, attachment: bool) -> Response:
        return FileResponse(
            path,
            media_type=media_type,
            filename=asset.filename,
            content_disposition_type="attachment" if attachment else "inline",
        )


INPUT_ADAPTERS: dict[str, InputAdapter] = {a.id: a for a in (UploadAdapter(), CaptureAdapter())}
OUTPUT_ADAPTERS: dict[str, OutputAdapter] = {a.id: a for a in (DownloadAdapter(),)}


def input_adapter(settings: Settings, adapter_id: str) -> InputAdapter:
    if adapter_id not in settings.input_adapter_ids or adapter_id not in INPUT_ADAPTERS:
        raise AdapterError(400, "Unknown or disabled input source")
    return INPUT_ADAPTERS[adapter_id]


def output_adapter(settings: Settings, adapter_id: str) -> OutputAdapter:
    if adapter_id not in settings.output_adapter_ids or adapter_id not in OUTPUT_ADAPTERS:
        raise AdapterError(404, "Output not available")
    return OUTPUT_ADAPTERS[adapter_id]
