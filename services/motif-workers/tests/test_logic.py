import pytest

from cer10ai_motif_workers.tools.audio_to_midi import (
    GridNote,
    RawNote,
    estimate_key,
    fold_tempo,
    quantize_notes,
    resolve_overlaps,
)


def raw(start: float, end: float, pitch: int = 60) -> RawNote:
    return RawNote(start_s=start, end_s=end, pitch=pitch, velocity=80)


def test_quantize_puts_the_first_note_on_beat_zero_and_snaps_to_the_grid() -> None:
    # 120 BPM = 2 beats per second; a sixteenth is 0.125 s.
    notes = quantize_notes([raw(1.03, 1.27), raw(1.52, 1.98, 62)], tempo_bpm=120, grid=0.25)
    assert [(n.start, n.duration) for n in notes] == [(0.0, 0.5), (1.0, 1.0)]


def test_quantize_never_produces_zero_length_notes() -> None:
    notes = quantize_notes([raw(0.0, 0.01)], tempo_bpm=120, grid=0.25)
    assert notes[0].duration == 0.25


def test_overlapping_notes_become_monophonic() -> None:
    notes = resolve_overlaps(
        [GridNote(60, 0.0, 2.0, 80), GridNote(62, 1.0, 1.0, 80), GridNote(64, 1.0, 0.5, 80)],
        grid=0.25,
    )
    assert [(n.pitch, n.start, n.duration) for n in notes] == [(60, 0.0, 1.0), (62, 1.0, 1.0)]


def test_key_estimation_distinguishes_major_and_minor() -> None:
    c_major = [
        GridNote(p, i, 1.0, 80) for i, p in enumerate([60, 62, 64, 65, 67, 69, 71, 72, 67, 60])
    ]
    a_minor = [
        GridNote(p, i, 1.0, 80) for i, p in enumerate([69, 71, 72, 71, 69, 64, 65, 64, 69, 76])
    ]
    assert estimate_key(c_major) == "C major"
    assert estimate_key(a_minor) == "A minor"


@pytest.mark.parametrize(
    ("bpm", "expected"), [(240, 120), (35, 70), (100, 100), (0, 100), (float("nan"), 100)]
)
def test_tempo_is_folded_into_a_playable_range(bpm: float, expected: float) -> None:
    assert fold_tempo(bpm) == expected
