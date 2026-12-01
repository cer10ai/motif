import logging
import wave
from dataclasses import dataclass
from pathlib import Path

import librosa
import mido
import numpy as np
from numpy.typing import NDArray

from ..errors import ToolError
from ..media import ProgressCallback, check_input_file, report, run_ffmpeg
from ..models import Note, TranscribeOptions, TranscribeResult

logger = logging.getLogger(__name__)

MAX_DURATION_S = 600.0
ANALYSIS_SR = 22050
ANALYSIS_SR_NORMALIZED = 44100
HOP = 512
FRAME = 2048
PITCH_SPLIT_SEMITONES = 0.8
PITCH_SPLIT_FRAMES = 3
MEDIAN_FRAMES = 5
TEMPO_RANGE = (70.0, 160.0)
TICKS_PER_BEAT = 480
BEATS_PER_BAR = 4
MAX_PEAKS = 400
MIN_PEAK_LEVEL = 1e-3
GRID_BEATS = {"1/4": 1.0, "1/8": 0.5, "1/16": 0.25, "1/32": 0.125}

_MAJOR_PROFILE = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
_MINOR_PROFILE = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
_MAJOR_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
_MINOR_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"]


@dataclass(frozen=True)
class RawNote:
    start_s: float
    end_s: float
    pitch: int
    velocity: int


@dataclass(frozen=True)
class GridNote:
    pitch: int
    start: float
    duration: float
    velocity: int


def audio_to_midi(
    src: Path,
    out_dir: Path,
    options: TranscribeOptions,
    progress: ProgressCallback | None = None,
    max_duration_s: float = MAX_DURATION_S,
) -> TranscribeResult:
    out_dir.mkdir(parents=True, exist_ok=True)
    report(progress, 0.0, "Normalizing audio")
    normalized = normalize_audio(src, out_dir / "normalized.wav", max_duration_s)
    samples = _read_wav(normalized)
    duration_s = len(samples) / ANALYSIS_SR_NORMALIZED
    if len(samples) == 0:
        raise ToolError("The recording is empty.")
    if float(np.max(np.abs(samples))) < MIN_PEAK_LEVEL:
        raise ToolError("The recording is silent.")
    peaks = compute_peaks(samples)

    report(progress, 0.15, "Loading audio")
    y, _ = librosa.load(str(normalized), sr=ANALYSIS_SR, mono=True)

    report(progress, 0.25, "Tracking pitch")
    raw_notes = detect_notes(y, options.min_note_ms)
    if not raw_notes:
        raise ToolError("No melody was detected in the recording.")

    report(progress, 0.75, "Estimating tempo")
    tempo = options.tempo_bpm if options.tempo_bpm is not None else estimate_tempo(y)

    report(progress, 0.85, "Quantizing notes")
    grid = GRID_BEATS[options.quantize]
    grid_notes = quantize_notes(raw_notes, tempo, grid)
    key = estimate_key(grid_notes)
    notes = [
        Note(id=f"n{i}", pitch=n.pitch, start=n.start, duration=n.duration, velocity=n.velocity)
        for i, n in enumerate(grid_notes)
    ]
    end_beat = max(n.start + n.duration for n in grid_notes)
    length_beats = float(max(1, int(np.ceil(end_beat / BEATS_PER_BAR - 1e-9))) * BEATS_PER_BAR)

    report(progress, 0.95, "Writing MIDI")
    midi_path = out_dir / "melody.mid"
    write_midi(grid_notes, tempo, key, midi_path)
    report(progress, 1.0, "Done")
    return TranscribeResult(
        duration_s=round(duration_s, 3),
        tempo_bpm=round(tempo, 2),
        key=key,
        time_signature="4/4",
        length_beats=length_beats,
        notes=notes,
        peaks=peaks,
        normalized_path=normalized,
        midi_path=midi_path,
    )


def normalize_audio(src: Path, dest: Path, max_duration_s: float) -> Path:
    resolved = check_input_file(src)
    run_ffmpeg(
        [
            "-i",
            str(resolved),
            "-vn",
            "-ac",
            "1",
            "-ar",
            str(ANALYSIS_SR_NORMALIZED),
            "-c:a",
            "pcm_s16le",
            "-t",
            str(max_duration_s + 1),
            "-f",
            "wav",
            str(dest),
        ]
    )
    if not dest.is_file():
        raise ToolError("The file does not contain audio.")
    with wave.open(str(dest), "rb") as w:
        frames = w.getnframes()
    if frames / ANALYSIS_SR_NORMALIZED > max_duration_s:
        raise ToolError(f"The recording is longer than {int(max_duration_s // 60)} minutes.")
    return dest


def _read_wav(path: Path) -> NDArray[np.float32]:
    with wave.open(str(path), "rb") as w:
        raw = w.readframes(w.getnframes())
    return np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0


def compute_peaks(samples: NDArray[np.float32], bins: int = MAX_PEAKS) -> list[float]:
    count = min(bins, len(samples))
    if count == 0:
        return []
    magnitudes = np.abs(samples)
    peaks = np.array([chunk.max() for chunk in np.array_split(magnitudes, count)])
    top = float(peaks.max())
    if top > 0:
        peaks = peaks / top
    return [round(float(p), 4) for p in peaks]


def _median_filter(values: NDArray[np.float64], width: int) -> NDArray[np.float64]:
    if len(values) < 3:
        return values
    half = width // 2
    padded = np.pad(values, half, mode="edge")
    return np.array([np.median(padded[i : i + width]) for i in range(len(values))])


def _voiced_runs(voiced: NDArray[np.bool_], max_gap: int = 1) -> list[tuple[int, int]]:
    """Index ranges [start, end) of voiced frames, bridging gaps of up to `max_gap` frames."""
    runs: list[tuple[int, int]] = []
    start: int | None = None
    gap = 0
    last = 0
    for i, v in enumerate(voiced):
        if v:
            if start is None:
                start = i
            gap = 0
            last = i
        elif start is not None:
            gap += 1
            if gap > max_gap:
                runs.append((start, last + 1))
                start = None
    if start is not None:
        runs.append((start, last + 1))
    return runs


def split_pitch_track(midi: NDArray[np.float64]) -> list[tuple[int, int]]:
    """Split a voiced run into segments where pitch moves >= ~1 semitone for several frames."""
    segments: list[tuple[int, int]] = []
    seg_start = 0
    pending = 0
    for j in range(len(midi)):
        reference = float(np.median(midi[seg_start:j])) if j > seg_start else float(midi[j])
        if abs(midi[j] - reference) >= PITCH_SPLIT_SEMITONES:
            pending += 1
        else:
            pending = 0
        if pending >= PITCH_SPLIT_FRAMES:
            boundary = j - PITCH_SPLIT_FRAMES + 1
            segments.append((seg_start, boundary))
            seg_start = boundary
            pending = 0
    segments.append((seg_start, len(midi)))
    return [(a, b) for a, b in segments if b > a]


def detect_notes(y: NDArray[np.float32], min_note_ms: int) -> list[RawNote]:
    f0, voiced_flag, _ = librosa.pyin(
        y,
        fmin=float(librosa.note_to_hz("C2")),
        fmax=float(librosa.note_to_hz("C6")),
        sr=ANALYSIS_SR,
        frame_length=FRAME,
        hop_length=HOP,
    )
    voiced = voiced_flag & ~np.isnan(f0)
    if not voiced.any():
        return []
    midi_track = np.full(len(f0), np.nan)
    midi_track[voiced] = librosa.hz_to_midi(f0[voiced])
    rms = librosa.feature.rms(y=y, frame_length=FRAME, hop_length=HOP)[0]
    rms = np.pad(rms, (0, max(0, len(f0) - len(rms))))[: len(f0)]
    frame_s = HOP / ANALYSIS_SR

    candidates: list[tuple[int, int, int, float]] = []
    for run_start, run_end in _voiced_runs(voiced):
        run = midi_track[run_start:run_end]
        # bridged gap frames are NaN; fill from the previous frame before smoothing
        for k in range(len(run)):
            if np.isnan(run[k]):
                run[k] = run[k - 1]
        smoothed = _median_filter(run, MEDIAN_FRAMES)
        for a, b in split_pitch_track(smoothed):
            pitch = int(round(float(np.median(smoothed[a:b]))))
            start, end = run_start + a, run_start + b
            candidates.append((start, end, pitch, float(np.mean(rms[start:end]))))

    min_frames = max(1, int(np.ceil(min_note_ms / 1000 / frame_s)))
    kept = [c for c in candidates if c[1] - c[0] >= min_frames]
    if not kept:
        return []
    loudest = max(c[3] for c in kept) or 1.0
    return [
        RawNote(
            start_s=start * frame_s,
            end_s=end * frame_s,
            pitch=min(127, max(0, pitch)),
            velocity=int(round(40 + 70 * min(1.0, level / loudest))),
        )
        for start, end, pitch, level in kept
    ]


def fold_tempo(bpm: float, low: float = TEMPO_RANGE[0], high: float = TEMPO_RANGE[1]) -> float:
    if bpm <= 0 or not np.isfinite(bpm):
        return 100.0
    while bpm < low:
        bpm *= 2
    while bpm > high:
        bpm /= 2
    return bpm


def estimate_tempo(y: NDArray[np.float32]) -> float:
    onset_env = librosa.onset.onset_strength(y=y, sr=ANALYSIS_SR, hop_length=HOP)
    if not onset_env.any():
        return 100.0
    tempo = librosa.feature.tempo(onset_envelope=onset_env, sr=ANALYSIS_SR, hop_length=HOP)
    return float(round(fold_tempo(float(np.atleast_1d(tempo)[0]))))


def resolve_overlaps(notes: list[GridNote], grid: float) -> list[GridNote]:
    """Make the notes monophonic: a note ends where the next one starts, no zero-length notes."""
    by_start: dict[float, GridNote] = {}
    for note in sorted(notes, key=lambda n: n.start):
        existing = by_start.get(note.start)
        if existing is None or note.duration >= existing.duration:
            by_start[note.start] = note
    ordered = [by_start[s] for s in sorted(by_start)]
    result: list[GridNote] = []
    for i, note in enumerate(ordered):
        duration = note.duration
        if i + 1 < len(ordered):
            duration = min(duration, ordered[i + 1].start - note.start)
        result.append(GridNote(note.pitch, note.start, max(grid, duration), note.velocity))
    return result


def quantize_notes(raw: list[RawNote], tempo_bpm: float, grid: float) -> list[GridNote]:
    """Snap notes to `grid` beats, with beat 0 at the first note's onset."""
    origin = min(n.start_s for n in raw)
    beats_per_s = tempo_bpm / 60.0
    snapped = [
        GridNote(
            pitch=n.pitch,
            start=round((n.start_s - origin) * beats_per_s / grid) * grid,
            duration=max(grid, round((n.end_s - n.start_s) * beats_per_s / grid) * grid),
            velocity=n.velocity,
        )
        for n in raw
    ]
    return resolve_overlaps(snapped, grid)


def estimate_key(notes: list[GridNote]) -> str:
    """Krumhansl-Schmuckler key finding on duration-weighted pitch classes."""
    histogram = np.zeros(12)
    for n in notes:
        histogram[n.pitch % 12] += n.duration
    if not histogram.any():
        return "C major"
    best_score = -2.0
    best = "C major"
    for tonic in range(12):
        for profile, names, mode in (
            (_MAJOR_PROFILE, _MAJOR_NAMES, "major"),
            (_MINOR_PROFILE, _MINOR_NAMES, "minor"),
        ):
            score = float(np.corrcoef(histogram, np.roll(profile, tonic))[0, 1])
            if score > best_score:
                best_score = score
                best = f"{names[tonic]} {mode}"
    return best


def _midi_key_name(key: str) -> str:
    tonic, mode = key.split()
    return tonic + ("m" if mode == "minor" else "")


def write_midi(notes: list[GridNote], tempo_bpm: float, key: str, path: Path) -> None:
    mid = mido.MidiFile(type=0, ticks_per_beat=TICKS_PER_BEAT)
    track = mido.MidiTrack()
    mid.tracks.append(track)
    track.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(tempo_bpm), time=0))
    track.append(mido.MetaMessage("time_signature", numerator=4, denominator=4, time=0))
    track.append(mido.MetaMessage("key_signature", key=_midi_key_name(key), time=0))
    track.append(mido.Message("program_change", program=0, time=0))
    cursor = 0
    for n in notes:
        start = round(n.start * TICKS_PER_BEAT)
        end = start + max(1, round(n.duration * TICKS_PER_BEAT))
        track.append(
            mido.Message("note_on", note=n.pitch, velocity=n.velocity, time=start - cursor)
        )
        track.append(mido.Message("note_off", note=n.pitch, velocity=0, time=end - start))
        cursor = end
    track.append(mido.MetaMessage("end_of_track", time=0))
    mid.save(str(path))
