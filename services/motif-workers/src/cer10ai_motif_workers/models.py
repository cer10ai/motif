from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

QuantizeGrid = Literal["1/4", "1/8", "1/16", "1/32"]
AudioFormat = Literal["wav", "mp3"]


class Note(BaseModel):
    id: str
    pitch: int
    start: float
    duration: float
    velocity: int


class TranscribeOptions(BaseModel):
    min_note_ms: int = Field(default=80, ge=20, le=1000)
    quantize: QuantizeGrid = "1/16"
    tempo_bpm: float | None = Field(default=None, ge=30, le=300)


class TranscribeResult(BaseModel):
    duration_s: float
    tempo_bpm: float
    key: str
    time_signature: str
    length_beats: float
    notes: list[Note]
    peaks: list[float]
    normalized_path: Path
    midi_path: Path


class ScoreOptions(BaseModel):
    title: str | None = Field(default=None, max_length=120)


class ScoreResult(BaseModel):
    musicxml_path: Path
    pdf_path: Path
    pages: int


class ConvertOptions(BaseModel):
    format: AudioFormat


class ConvertResult(BaseModel):
    path: Path
    format: AudioFormat
    duration_s: float
