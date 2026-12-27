"""Delay recovery in digital double talk. Python 3.10+ and NumPy 2.2.6.

    python delay_recovery.py mini_speech_commands.zip
    python delay_recovery.py mini_speech_commands.zip --method direct

Pete Warden, Speech Commands, CC BY 4.0. TensorFlow mini subset.
https://arxiv.org/abs/1804.03209
https://www.tensorflow.org/tutorials/audio/simple_audio
https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip

This program reads a local ZIP in memory. It returns only aggregate results.
Calibration uses the mixed microphone and reference. The scorer knows the
clean near-end waveform, the true echo and the injected delay trajectory.
"""

import argparse
from collections import Counter, defaultdict
import io
import json
from pathlib import Path
import wave
from zipfile import ZipFile

import numpy as np


WORDS = {"left", "right", "up", "down", "go", "stop", "yes", "no"}
RATE = 16000
CAL = (3200, 6400)
SCORE = (8000, 12800)
DELAYS = (32, 80, 128, 176, 224, 272)
MAX_LAG = 320
GROUPS = 290
UNUSED = 10
PAIR_SEED, BOOT_SEED, REPEATS = 39017, 7812, 2000
DIRECT_CHECKS = 12
CONDITIONS = ("constant", "jump", "stepped_drift", "unrelated")


def pairing(names):
    """Group by speaker proxy and draw one clip per selected proxy, without audio."""
    bank = defaultdict(list)
    counts = Counter()
    for name in sorted(names):
        path = Path(name)
        if not name.startswith("mini_speech_commands/") or path.suffix != ".wav":
            continue
        label = path.parent.name
        speaker, sep, _ = path.stem.partition("_nohash_")
        if label not in WORDS or not sep or not speaker:
            raise ValueError("Unexpected class or recording name")
        counts[label] += 1
        bank[speaker].append(name)
    if counts != Counter({word: 1000 for word in WORDS}) or len(bank) != 6 * GROUPS + UNUSED:
        raise ValueError("Expected all 8000 recordings and 1750 speaker proxies")
    if sum(len(set(v)) for v in bank.values()) != 8000:
        raise ValueError("Duplicate recording path")
    rng = np.random.Generator(np.random.PCG64(PAIR_SEED))
    speakers = sorted(bank)
    selected = []
    for index in rng.permutation(len(speakers))[:6 * GROUPS]:
        options = bank[speakers[index]]
        selected.append(options[rng.integers(len(options))])
    return [tuple(selected[i:i + 3]) for i in range(0, len(selected), 3)]


def read_clip(z, name):
    if z.getinfo(name).file_size > 40000:
        raise ValueError("Unexpected file size")
    with wave.open(io.BytesIO(z.read(name)), "rb") as f:
        if (f.getnchannels(), f.getframerate(), f.getsampwidth()) != (1, RATE, 2):
            raise ValueError("Expected mono 16 kHz PCM16")
        frames = f.getnframes()
        samples = np.frombuffer(f.readframes(frames), dtype="<i2")
        if len(samples) != frames or not 0 < frames <= RATE:
            raise ValueError("Invalid audio length")
    x = np.zeros(RATE, dtype=np.int64)
    x[:frames] = samples
    return x


def energy(x):
    """The experiment uses widened PCM16 integers throughout."""
    return int(x @ x)


def by_correlation(mic, ref):
    """All 321 lag losses from a dot product and sliding energy sums."""
    length = len(mic)
    if len(ref) != length + MAX_LAG:
        raise ValueError("Invalid calibration context")
    prefix = np.empty(len(ref) + 1, dtype=np.int64)
    prefix[0] = 0
    np.cumsum(ref * ref, out=prefix[1:])
    reference_energy = prefix[length:] - prefix[:-length]
    # Valid correlation starts with the oldest possible reference window.
    dot = np.correlate(ref, mic, mode="valid")
    return (energy(mic) + reference_energy - 2 * dot)[::-1]


def by_direct(mic, ref):
    """Independent integer computation without cross-correlation."""
    if len(ref) != len(mic) + MAX_LAG:
        raise ValueError("Invalid calibration context")
    costs = np.empty(MAX_LAG + 1, dtype=np.int64)
    for lag in range(MAX_LAG + 1):
        start = MAX_LAG - lag
        diff = mic - ref[start:start + len(mic)]
        costs[lag] = (diff * diff).sum(dtype=np.int64)
    return costs


def decide(costs, untreated, fixed):
    """Use the common pilot lag on every miss. Never discard a trial."""
    best = int(np.argmin(costs))
    if costs[best] >= untreated:
        return fixed, "no_improvement"
    if np.count_nonzero(costs == costs[best]) != 1:
        return fixed, "ambiguous"
    return best, "accepted"


def calibrate(near, playback, other, delay, method, check=False):
    """No samples at or after CAL[1] participate in fitting."""
    start, stop = CAL
    speech = near[start:stop]
    echo = playback[start - delay:stop - delay]
    mic = speech + echo
    values = []
    for source in (playback, other):
        context = source[start - MAX_LAG:stop]
        costs = method(mic, context)
        if check:
            alternate = by_direct if method is by_correlation else by_correlation
            if not np.array_equal(costs, alternate(mic, context)):
                raise ArithmeticError("Lag tables disagree")
        if np.any(costs < 0):
            raise ArithmeticError("Negative calibration loss")
        values.append(costs)
    return values, energy(mic), bool(np.any(speech) and np.any(echo))


def fit_fixed(z, triples, method):
    losses = np.zeros((2, MAX_LAG + 1), dtype=np.int64)
    for triple in triples:
        clips = [read_clip(z, path)[:CAL[1]] for path in triple]
        for d in DELAYS:
            tables, _, _ = calibrate(*clips, d, method)
            losses += np.stack(tables)
    return [int(d) for d in losses.argmin(axis=1)]


def make_echo(playback, index, condition):
    """Construct the scored echo from earlier reference samples without wraparound."""
    d = DELAYS[index]
    adjacent = DELAYS[index ^ 1]
    t = np.arange(*SCORE)
    if condition == "jump":
        lag = adjacent
    elif condition == "stepped_drift":
        step = (t - SCORE[0]) * 4 // len(t)
        lag = d + (1 if adjacent > d else -1) * step
    elif condition in ("constant", "unrelated"):
        lag = d
    else:
        raise ValueError("Unknown trajectory")
    return playback[t - lag]


def oracle_copy(playback, index, condition):
    """Reconstruct the known trajectory independently with consecutive slices."""
    d = DELAYS[index]
    direction = 1 if index % 2 == 0 else -1
    a, b = SCORE
    step = (b - a) // 4
    blocks = []
    for i in range(4):
        offset = {"constant": 0, "unrelated": 0, "jump": 48, "stepped_drift": i}[condition]
        pos = a + i * step - d - direction * offset
        blocks.append(playback[pos:pos + step])
    return np.concatenate(blocks)


def score(near, playback, other, index, condition, fixed, fitted):
    a, b = SCORE
    speech = near[a:b]
    echo = make_echo(playback, index, condition)
    mic = speech + echo
    source = other if condition == "unrelated" else playback
    oracle = oracle_copy(playback, index, condition)
    if not np.array_equal(mic - oracle, speech) or not np.array_equal(mic - speech, echo):
        raise ArithmeticError("Failed known-path or untreated control")
    raw = energy(echo)
    residuals = []
    for lag in (fixed, fitted):
        shifted = source[a - lag:b - lag]
        error = mic - shifted - speech
        measured = int(np.sum(error * error, dtype=np.int64))
        if measured != raw + energy(shifted) - 2 * int(echo @ shifted):
            raise ArithmeticError("Residual energies disagree")
        residuals.append(measured)
    return raw, *residuals, int(raw > 0 and np.any(speech))


def comparison(a, b):
    return {"lower": int((a < b).sum()), "tie": int((a == b).sum()), "higher": int((a > b).sum())}


def summary(condition, fixed, records):
    # Each row is one speaker triple, each column one of its six delay trials.
    power = np.array(records, dtype=np.int64).reshape(GROUPS, len(DELAYS), -1)
    raw, base, fitted, active, calibration_active, accepted, ambiguous, no_gain, exact = power.transpose(2, 0, 1)
    denominator = int(raw.sum())
    if denominator <= 0:
        raise ArithmeticError("Undefined aggregate echo energy")
    if not np.all(accepted + ambiguous + no_gain == 1):
        raise ArithmeticError("Detection counts disagree")
    out = {
        "condition": condition, "trials": int(raw.size), "fixed_lag_samples": fixed,
        "both_nonzero_calibration": int(calibration_active.sum()),
        "both_nonzero_evaluation": int(active.sum()),
        "zero_echo_evaluation": int((raw == 0).sum()),
        "accepted": int(accepted.sum()), "accepted_at_injected_start_lag": int(exact.sum()),
        "fallback": int(ambiguous.sum() + no_gain.sum()), "ambiguous": int(ambiguous.sum()),
        "no_improvement": int(no_gain.sum()), "untreated_energy": denominator,
        "fixed_energy": int(base.sum()), "fitted_energy": int(fitted.sum()), "oracle_energy": 0,
        "fixed_ratio": round(int(base.sum()) / denominator, 8),
        "fitted_ratio": round(int(fitted.sum()) / denominator, 8),
        "normalized_saving": round(int((base - fitted).sum()) / denominator, 8),
        "fitted_vs_fixed": comparison(fitted, base),
        "fitted_vs_untreated": comparison(fitted, raw),
        "fixed_vs_untreated": comparison(base, raw),
    }
    return out, np.stack([raw.sum(axis=1), (base - fitted).sum(axis=1)], axis=1)


def interval(totals):
    rng = np.random.Generator(np.random.PCG64(BOOT_SEED))
    draw = rng.integers(len(totals), size=(REPEATS, len(totals)))
    pooled = totals[draw].sum(axis=1)
    if np.any(pooled[:, 0] <= 0):
        raise ArithmeticError("Undefined resampled denominator")
    values = pooled[:, 1] / pooled[:, 0]
    return [round(float(v), 8) for v in np.quantile(values, (0.025, 0.975))]


def run(archive: Path, *, method: str = "correlation") -> dict:
    """Run the fixed experiment. The slower direct path can replicate the full sweep."""
    solver = {"correlation": by_correlation, "direct": by_direct}[method]
    if SCORE[0] - MAX_LAG < CAL[1]:
        raise ValueError("Calibration and evaluation must be disjoint")
    records = {condition: [] for condition in CONDITIONS}
    with ZipFile(archive) as z:
        triples = pairing(z.namelist())
        fixed = fit_fixed(z, triples[:GROUPS], solver)
        for number, triple in enumerate(triples[GROUPS:]):
            clips = [read_clip(z, path) for path in triple]
            for index, d in enumerate(DELAYS):
                tables, untreated, active = calibrate(*clips, d, solver, number < DIRECT_CHECKS)
                estimates = [decide(tbl, untreated, lag) for tbl, lag in zip(tables, fixed)]
                for condition in CONDITIONS:
                    k = int(condition == "unrelated")
                    estimate, status = estimates[k]
                    energies = score(*clips, index, condition, fixed[k], estimate)
                    ok = status == "accepted"
                    records[condition].append((*energies, active, ok, status == "ambiguous",
                                               status == "no_improvement", ok and estimate == d))
    cases = []
    primary = {}
    for condition in CONDITIONS:
        k = int(condition == "unrelated")
        row, totals = summary(condition, fixed[k], records[condition])
        if condition == "constant":
            primary = {"condition": condition, "normalized_saving": row["normalized_saving"],
                       "triplet_interval": interval(totals)}
        cases.append(row)
    if cases[0]["fixed_energy"] != cases[1]["fixed_energy"]:
        raise ArithmeticError("Balanced jump must preserve total fixed-lag loss")
    if any(cases[i]["untreated_energy"] != cases[0]["untreated_energy"] for i in (1, 3)):
        raise ArithmeticError("Balanced control changed untreated energy")
    return {
        "study": "delay-recovery-v1", "data": "mini_speech_commands", "hz": RATE,
        "speaker_proxies": 6 * GROUPS + UNUSED, "unused_speakers": UNUSED,
        "pilot_triples": GROUPS, "evaluation_triples": GROUPS, "pairing_seed": PAIR_SEED,
        "true_delays_samples": list(DELAYS), "calibration_half_open": list(CAL),
        "evaluation_half_open": list(SCORE), "search_inclusive": [0, MAX_LAG],
        "trials_per_condition": GROUPS * len(DELAYS), "resamples": REPEATS,
        "resampling_seed": BOOT_SEED, "direct_checks": 2 * DIRECT_CHECKS * len(DELAYS),
        "oracle_checks": len(CONDITIONS) * GROUPS * len(DELAYS),
        "primary": primary, "conditions": cases,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--method", choices=("correlation", "direct"), default="correlation")
    args = parser.parse_args()
    print(json.dumps(run(args.archive, method=args.method), indent=2, allow_nan=False))
