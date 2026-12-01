from pathlib import Path

import mido
import music21 as m21
import pytest

from cer10ai_motif_workers.errors import ToolError
from cer10ai_motif_workers.models import ConvertOptions, ScoreOptions
from cer10ai_motif_workers.tools.convert_audio import convert_audio
from cer10ai_motif_workers.tools.midi_to_score import midi_to_score

from .conftest import needs_ffmpeg
from .synth import melody, write_wav


def write_midi(path: Path, pitches: list[int]) -> Path:
    mid = mido.MidiFile(type=0, ticks_per_beat=480)
    track = mido.MidiTrack()
    mid.tracks.append(track)
    track.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(100), time=0))
    for pitch in pitches:
        track.append(mido.Message("note_on", note=pitch, velocity=80, time=0))
        track.append(mido.Message("note_off", note=pitch, velocity=0, time=240))
    mid.save(str(path))
    return path


def test_midi_becomes_musicxml_and_a_pdf(tmp_path: Path) -> None:
    pitches = [60, 62, 64, 65, 67, 69, 71, 72]
    src = write_midi(tmp_path / "melody.mid", pitches)

    result = midi_to_score(src, tmp_path / "out", ScoreOptions(title="Hook idea"))

    parsed = m21.converter.parse(str(result.musicxml_path))
    assert [n.pitches[0].midi for n in parsed.recurse().notes] == pitches
    assert "Hook idea" in result.musicxml_path.read_text()
    assert "Fragment" not in result.musicxml_path.read_text()
    assert result.pdf_path.read_bytes().startswith(b"%PDF")
    assert result.pages >= 1


def test_empty_midi_is_rejected(tmp_path: Path) -> None:
    src = write_midi(tmp_path / "empty.mid", [])
    with pytest.raises(ToolError):
        midi_to_score(src, tmp_path / "out", ScoreOptions())


def test_non_midi_is_rejected(tmp_path: Path) -> None:
    src = tmp_path / "bad.mid"
    src.write_bytes(b"not a midi file")
    with pytest.raises(ToolError):
        midi_to_score(src, tmp_path / "out", ScoreOptions())


@needs_ffmpeg
@pytest.mark.parametrize("fmt", ["wav", "mp3"])
def test_convert_audio(tmp_path: Path, fmt: str) -> None:
    src = write_wav(tmp_path / "in.wav", melody([60, 64], 0.5))
    result = convert_audio(src, tmp_path / "out", ConvertOptions(format=fmt))  # pyright: ignore[reportArgumentType]
    assert result.path.name == f"audio.{fmt}"
    assert result.path.stat().st_size > 0
    assert result.duration_s == pytest.approx(1.3, abs=0.2)
