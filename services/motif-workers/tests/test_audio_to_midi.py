from pathlib import Path

import mido
import pytest

from cer10ai_motif_workers.errors import ToolError
from cer10ai_motif_workers.models import TranscribeOptions
from cer10ai_motif_workers.tools.audio_to_midi import audio_to_midi

from .conftest import needs_ffmpeg
from .synth import SR, melody, tone, write_wav

pytestmark = needs_ffmpeg

PITCHES = [60, 62, 64, 67, 64, 62, 60]


@pytest.fixture(scope="module")
def sung(tmp_path_factory: pytest.TempPathFactory) -> Path:
    # At 120 BPM a note plus its gap (0.25 s) is half a beat.
    path = tmp_path_factory.mktemp("audio") / "melody.wav"
    return write_wav(path, melody(PITCHES, 0.2, gap_s=0.05))


def test_recovers_pitches_timing_and_key(sung: Path, tmp_path: Path) -> None:
    stages: list[tuple[float, str]] = []
    result = audio_to_midi(
        sung,
        tmp_path,
        TranscribeOptions(tempo_bpm=120, quantize="1/8"),
        progress=lambda value, message: stages.append((value, message)),
    )

    assert [n.pitch for n in result.notes] == PITCHES
    assert [n.start for n in result.notes] == [0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0]
    assert result.tempo_bpm == 120
    assert result.key == "C major"
    assert result.time_signature == "4/4"
    assert result.length_beats == 4
    assert [n.id for n in result.notes][:2] == ["n0", "n1"]
    assert len(result.peaks) <= 400
    assert all(0 <= p <= 1 for p in result.peaks)
    assert max(result.peaks) > 0.5
    assert result.duration_s == pytest.approx(len(melody(PITCHES, 0.2)) / SR, abs=0.05)
    assert stages[0][0] == 0.0
    assert stages[-1] == (1.0, "Done")
    assert [value for value, _ in stages] == sorted(value for value, _ in stages)


def test_midi_file_matches_the_notes(sung: Path, tmp_path: Path) -> None:
    result = audio_to_midi(sung, tmp_path, TranscribeOptions(tempo_bpm=120, quantize="1/8"))
    midi = mido.MidiFile(str(result.midi_path))
    assert midi.ticks_per_beat == 480
    on = [m for m in midi.tracks[0] if m.type == "note_on" and m.velocity > 0]
    assert [m.note for m in on] == PITCHES
    tempo = next(m.tempo for m in midi.tracks[0] if m.type == "set_tempo")
    assert mido.tempo2bpm(tempo) == pytest.approx(120)


def test_estimates_tempo_when_not_given(sung: Path, tmp_path: Path) -> None:
    result = audio_to_midi(sung, tmp_path, TranscribeOptions())
    assert 70 <= result.tempo_bpm <= 160
    assert [n.pitch for n in result.notes] == PITCHES


def test_min_note_length_drops_short_blips(tmp_path: Path) -> None:
    import numpy as np

    samples = np.concatenate([melody([60], 0.4), tone(72, 0.05), np.zeros(SR // 10), tone(64, 0.4)])
    src = write_wav(tmp_path / "blip.wav", samples)
    result = audio_to_midi(src, tmp_path / "out", TranscribeOptions(min_note_ms=150))
    assert [n.pitch for n in result.notes] == [60, 64]


def test_silence_is_rejected(tmp_path: Path) -> None:
    import numpy as np

    src = write_wav(tmp_path / "silence.wav", np.zeros(SR))
    with pytest.raises(ToolError, match="silent"):
        audio_to_midi(src, tmp_path / "out", TranscribeOptions())


def test_non_audio_is_rejected(tmp_path: Path) -> None:
    src = tmp_path / "notes.txt"
    src.write_text("this is not audio")
    with pytest.raises(ToolError):
        audio_to_midi(src, tmp_path / "out", TranscribeOptions())


def test_overlong_recordings_are_rejected(sung: Path, tmp_path: Path) -> None:
    with pytest.raises(ToolError):
        audio_to_midi(sung, tmp_path, TranscribeOptions(), max_duration_s=1.0)
