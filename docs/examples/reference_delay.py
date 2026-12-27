"""A controlled playback-reference delay sweep. Python 3.10+, NumPy 2.2.6.

Usage:
    python reference_delay.py mini_speech_commands.zip
    python reference_delay.py mini_speech_commands.zip --method waveform

Data: Pete Warden, Speech Commands, CC BY 4.0, TensorFlow mini subset.
https://arxiv.org/abs/1804.03209
https://www.tensorflow.org/tutorials/audio/simple_audio
https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip

A unit-gain copy of the recording is the entire echo. Delay the subtraction
reference by d samples, fill with zeros and retain the tail. No speech recognizer,
room response, adaptive filter or real-time device is involved.
"""

import argparse
from collections import Counter
import io
import json
from pathlib import Path
import wave
from zipfile import ZipFile

import numpy as np

DELAYS = (0, 1, 2, 4, 8, 16, 32, 80, 160, 320)
GAINS_X2 = (2, 1)
WORDS = {"left", "right", "up", "down", "go", "stop", "yes", "no"}
FS = 16000
RESAMPLES = 2000
SEED = 1709


def clips(archive):
    with ZipFile(archive) as z:
        names = sorted(p for p in z.namelist() if p.startswith("mini_speech_commands/")
                       and p.endswith(".wav") and Path(p).parent.name in WORDS)
        if len(set(names)) != 8000 or Counter(Path(p).parent.name for p in names) != Counter(
                {word: 1000 for word in WORDS}):
            raise ValueError("Expected the eight-class mini Speech Commands archive")
        for name in names:
            if "_nohash_" not in name or z.getinfo(name).file_size > 40000:
                raise ValueError("Unexpected recording metadata")
            with wave.open(io.BytesIO(z.read(name)), "rb") as f:
                if (f.getnchannels(), f.getframerate(), f.getsampwidth()) != (1, FS, 2):
                    raise ValueError("Expected mono 16 kHz PCM16")
                size = f.getnframes()
                a = np.frombuffer(f.readframes(size), dtype="<i2")
                if not (len(a) == size and 0 < size <= FS):
                    raise ValueError("Invalid clip length")
            yield Path(name).stem.split("_nohash_")[0], a


def energy(x):
    # PCM16 products and all sums fit in signed 64 bits for these clip lengths.
    return np.einsum("ij,ij->i", x, x, dtype=np.int64)


def by_dot(x, d, twice_gain):
    """Compute four times residual energy from the unnormalized autocorrelation."""
    e = energy(x)
    if d == 0:
        dot = e
    elif d >= x.shape[1]:
        dot = 0
    else:
        dot = np.einsum("ij,ij->i", x[:, d:], x[:, :-d], dtype=np.int64)
    return (4 + twice_gain ** 2) * e - 4 * twice_gain * dot


def by_wave(x, d, twice_gain):
    """Build the two waveforms directly. No autocorrelation or wraparound."""
    stop = x.shape[1]
    diff = np.zeros((len(x), stop + d), dtype=np.int64)
    diff[:, :stop] = 2 * x.astype(np.int64)
    diff[:, d:] -= twice_gain * x.astype(np.int64)
    return (diff * diff).sum(axis=1, dtype=np.int64)


def synthetic_checks():
    """Exact controls, including a final-sample impulse whose tail would be lost."""
    signals = np.array([[0, 0, 0, 0, 0, 1], [3, -3, 3, -3, 3, -3],
                        [-32768, 32767, -2, 4, 0, -12], [0, 0, 0, 0, 0, 0]], dtype=np.int64)
    for d in (0, 1, 2, 3, 6, 9):
        for g in (1, 2):
            if not np.array_equal(by_dot(signals, d, g), by_wave(signals, d, g)):
                raise ArithmeticError("Synthetic controls disagree")
    impulse, periodic = signals[0:1], signals[1:2]
    base = int(energy(impulse)[0])
    shifted = int(by_wave(impulse, 1, 2)[0]) // 4
    alternating = [int(by_wave(periodic, d, 2)[0]) // 4 for d in (0, 1, 2)]
    if (base, shifted, alternating) != (1, 2, [0, 198, 36]):
        raise ArithmeticError("Unexpected synthetic energies")
    return {"agreements": 48, "gain": 1, "last_sample_impulse": {"original_energy": base,
            "lag_one_energy": shifted}, "alternating": {"original_energy": int(energy(periodic)[0]),
            "lag_0_1_2_energy": alternating}}


def dictionary():
    return {
        "worse": "Number of recordings with residual energy strictly above original energy.",
        "ties": "Number of recordings with equal energies.",
        "median_energy_ratio": "Median of residual energy divided by original energy across clips.",
        "speaker_mean": "For each filename speaker proxy, divide worse clips by all its clips. "
                        "Average those fractions across proxies with equal weight.",
        "speaker_interval": "Percentile interval for the equal-proxy mean fraction worse.",
        "zero_delay_half_gain": "Every clip retains 0.25 of its energy. Zero clips get worse, "
                                "so both the pooled fraction worse and speaker_mean are zero.",
        "unit": "All fractions and ratios are dimensionless. Counts refer to whole clips.",
    }


def measure(archive, method="formula"):
    implementation = {"formula": by_dot, "waveform": by_wave}[method]
    conditions = [(d, g) for g in GAINS_X2 for d in DELAYS]
    rows, groups, buf = [], [], []
    skipped = 0

    def process():
        x = np.zeros((len(buf), FS), dtype=np.int64)
        for j, (_, a) in enumerate(buf):
            x[j, :len(a)] = a
        denom = 4 * energy(x)
        if np.any(denom == 0):
            raise ValueError("Unfiltered silence")
        powers = np.column_stack([implementation(x, d, k) for d, k in conditions])
        if np.any(powers < 0):
            raise ArithmeticError("Negative energy")
        rows.append((powers, denom))
        groups.extend(s for s, _ in buf)
        buf.clear()

    for speaker, clip in clips(archive):
        if not np.any(clip):
            skipped += 1
            continue
        buf.append((speaker, clip))
        if len(buf) == 64:
            process()
    if buf:
        process()
    powers = np.concatenate([a for a, _ in rows])
    denom = np.concatenate([b for _, b in rows])
    return powers, denom, groups, skipped


def summarize(powers, denom, groups, skipped):
    ratio = powers / denom[:, None]
    worse = powers > denom[:, None]  # A tie does not count as an increase.
    ids, inverse = np.unique(groups, return_inverse=True)
    # Equal weight per speaker proxy, with the same draws for every condition.
    weights = np.bincount(inverse)
    per_id = np.zeros((len(ids), worse.shape[1]))
    np.add.at(per_id, inverse, worse.astype(float))
    per_id /= weights[:, None]
    rng = np.random.default_rng(SEED)
    boot = []
    for _ in range(RESAMPLES // 50):
        draw = rng.integers(0, len(ids), (50, len(ids)))
        boot.append(per_id[draw].mean(axis=1))
    draws = np.vstack(boot)
    lows, highs = np.quantile(draws, (0.025, 0.975), axis=0)
    cases = []
    for j, (d, k) in enumerate((d, k) for k in GAINS_X2 for d in DELAYS):
        cases.append({"delay_samples": d, "gain": k / 2,
                      "worse": int(worse[:, j].sum()),
                      "ties": int((powers[:, j] == denom).sum()),
                      "median_energy_ratio": round(float(np.median(ratio[:, j])), 8),
                      "speaker_mean": round(float(per_id[:, j].mean()), 8),
                      "speaker_interval": [round(float(lows[j]), 8), round(float(highs[j]), 8)]})
    return {"study": "reference-delay-v1", "data": "mini_speech_commands", "hz": FS,
            "n_clips": len(denom), "zero_energy_exclusions": skipped, "speaker_proxies": len(ids),
            "resamples": RESAMPLES, "resampling_seed": SEED, "conditions": cases}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--method", choices=("formula", "waveform"), default="formula")
    args = parser.parse_args()
    report = summarize(*measure(args.archive, args.method))
    report["synthetic_controls"] = synthetic_checks()
    report["metric_definitions"] = dictionary()
    print(json.dumps(report, indent=2))
