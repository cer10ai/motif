import wave
from pathlib import Path

import numpy as np

SR = 22050


def midi_to_hz(pitch: int) -> float:
    return 440.0 * 2 ** ((pitch - 69) / 12)


def tone(pitch: int, seconds: float, amplitude: float = 0.5) -> np.ndarray:
    t = np.arange(int(seconds * SR)) / SR
    f = midi_to_hz(pitch)
    wave_ = sum(amplitude / (h * 1.5) * np.sin(2 * np.pi * f * h * t) for h in (1, 2, 3))
    fade = min(len(t) // 4, int(0.01 * SR))
    envelope = np.ones(len(t))
    envelope[:fade] = np.linspace(0, 1, fade)
    envelope[len(t) - fade :] = np.linspace(1, 0, fade)
    return np.asarray(wave_ * envelope)


def melody(
    pitches: list[int], note_s: float, gap_s: float = 0.05, lead_s: float = 0.2
) -> np.ndarray:
    parts = [np.zeros(int(lead_s * SR))]
    for p in pitches:
        parts += [tone(p, note_s), np.zeros(int(gap_s * SR))]
    return np.concatenate(parts)


def write_wav(path: Path, samples: np.ndarray, sr: int = SR) -> Path:
    data = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(data.tobytes())
    return path
