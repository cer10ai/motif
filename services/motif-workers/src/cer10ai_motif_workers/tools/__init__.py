from collections.abc import Callable
from typing import Any

from .audio_to_midi import audio_to_midi
from .convert_audio import convert_audio
from .midi_to_score import midi_to_score

TOOLS: dict[str, Callable[..., Any]] = {
    "audio_to_midi": audio_to_midi,
    "midi_to_score": midi_to_score,
    "convert_audio": convert_audio,
}
