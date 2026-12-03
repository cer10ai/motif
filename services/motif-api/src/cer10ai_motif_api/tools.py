"""Worker tool descriptions: the contract shared by the API, the workers and (later) the LLM agent.

Each tool takes one Asset and options and returns Assets. The API validates and queues calls; the
workers (`cer10ai-motif-workers`) implement them under the same names.
"""

from dataclasses import dataclass
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class AudioToMidiOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    min_note_ms: int = Field(80, ge=20, le=1000)
    quantize: Literal["1/4", "1/8", "1/16", "1/32"] = "1/16"
    tempo_bpm: float | None = Field(None, ge=30, le=300)


class MidiToScoreOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(None, max_length=120)


class ConvertAudioOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    format: Literal["wav", "mp3"] = "wav"


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    input_kind: Literal["audio", "midi", "score"]
    output_kinds: tuple[str, ...]
    options_model: type[BaseModel]

    def schema(self) -> dict[str, Any]:
        return {
            "asset_id": {"type": "string", "kind": self.input_kind},
            "options": self.options_model.model_json_schema(),
        }


TOOLS: dict[str, ToolSpec] = {
    spec.name: spec
    for spec in (
        ToolSpec(
            name="audio_to_midi",
            description="Transcribe a sung or played melody (audio asset) to a MIDI asset",
            input_kind="audio",
            output_kinds=("midi", "audio"),
            options_model=AudioToMidiOptions,
        ),
        ToolSpec(
            name="midi_to_score",
            description="Engrave a MIDI asset as sheet music (PDF and MusicXML score assets)",
            input_kind="midi",
            output_kinds=("score",),
            options_model=MidiToScoreOptions,
        ),
        ToolSpec(
            name="convert_audio",
            description="Encode an audio asset as WAV or MP3",
            input_kind="audio",
            output_kinds=("audio",),
            options_model=ConvertAudioOptions,
        ),
    )
}
