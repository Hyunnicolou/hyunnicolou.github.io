"""Within-corpus scale diagnostic for one already-frozen refresh-policy-v1 gate.

Python 3.10+, NumPy 2.2.6, refresh_policy.py and delay_recovery.py.
Place all three scripts together. Pass the same --params object as the parent.
No policy selection, training, model calls, downloads or network requests.

Speech Commands, Pete Warden, CC BY 4.0. TensorFlow mini subset.
https://arxiv.org/abs/1804.03209
https://www.tensorflow.org/tutorials/audio/simple_audio

A standalone replay cannot prove which policy was frozen. The study journal
must verify identity against the parent before invoking the scorer.
"""

import argparse
from collections import defaultdict
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np

if __package__:
    from . import refresh_policy as parent
else:
    import refresh_policy as parent


MAGNITUDES = (1, 4, 16, 48)
TRIPLES = 100
PRIMARY = 1440
CLIP_SEED = 84739
LAG_SEED = 61091
CHECKS = 4


def _check_protocol():
    if (parent.PAIR_SEED != 59239 or parent.SPEAKERS != 1750 or 3 * parent.TRIPLES != PRIMARY
            or parent.START != (3200, 4800) or parent.DECIDE != (6400, 8000)
            or parent.SCORE != (9600, 12800) or parent.SWITCH != 5600
            or parent.LOW_LAG != (24, 248) or parent.SEARCH != 320
            or parent.base.MAX_LAG != 320 or parent.base.RATE != 16000
            or parent.POLICIES != ("frozen", "unconditional", "candidate")
            or parent.SHIFTS != (1, 4, 16, 32) or parent.GAINS != (0, 250, 1000, 2500)):
        raise ValueError("Parent protocol mismatch")


def _proxy(name):
    return Path(name).stem.split("_nohash_")[0]


def pairing(names):
    """Reconstruct the parent allocation from paths only. Never reuse a proxy."""
    ordered = sorted(names)
    primary = {_proxy(name) for group in parent.pairing(ordered) for name in group}
    bank = defaultdict(list)
    for name in ordered:
        if name.startswith("mini_speech_commands/") and name.endswith(".wav"):
            bank[_proxy(name)].append(name)
    ids = sorted(bank)
    rng = np.random.Generator(np.random.PCG64(parent.PAIR_SEED))
    shuffled = [ids[i] for i in rng.permutation(len(ids))]
    if len(primary) != PRIMARY or set(shuffled[:PRIMARY]) != primary or len(shuffled) != 1750:
        raise ValueError("The parent assignment could not be reproduced")
    assigned = shuffled[PRIMARY:PRIMARY + 3 * TRIPLES]
    if len(set(assigned)) != 3 * TRIPLES or primary.intersection(assigned):
        raise ValueError("Duplicate or overlapping proxy")
    picks = np.random.Generator(np.random.PCG64(CLIP_SEED))
    files = [bank[key][picks.integers(len(bank[key]))] for key in assigned]
    return [tuple(files[i:i + 3]) for i in range(0, len(files), 3)]


def _lags():
    rng = np.random.Generator(np.random.PCG64(LAG_SEED))
    low, high = parent.LOW_LAG
    return [int(x) for x in rng.integers(low, high + 1, size=TRIPLES)]


def _tables(clips, lower, solver, check):
    # The third role has no waveform in this two-branch diagnostic.
    prefix = (clips[0][:parent.DECIDE[1]], clips[1][:parent.DECIDE[1]], None)
    rows = {}
    for difference in (0,) + MAGNITUDES:
        lag = lower + difference
        first, raw, _ = parent._window(prefix, lag, parent.START, False, solver, check)
        old, _ = parent.base.decide(first, raw, 0)
        refresh, volume, active = parent._window(prefix, lag, parent.DECIDE, False, solver, check)
        rows[lag] = old, refresh, volume, active
    return rows


def _direction(clips, tables, start, end, params):
    """Score both branches without passing the true lag to the gate."""
    old = tables[start][0]
    branches = {}
    for branch, lag in (("stable", start), ("jump", end)):
        _, loss, raw, active = tables[lag]
        chosen, reason = parent._gate(old, loss, raw, params)
        estimates = {"frozen": old, "unconditional": int(np.argmin(loss)), "candidate": chosen}
        branches[branch] = (lag, estimates, reason, active)
    for lag, estimates, _, _ in branches.values():
        parent._score(clips, lag, estimates)
    frozen, always, gated = parent._successes(start, old, branches)
    if frozen or (gated and abs(end - start) < params["min_shift_samples"]):
        raise ArithmeticError("Exact paired success contradicts the gate")
    return gated, always


def _triple(clips, lower, params, solver, check):
    tables = _tables(clips, lower, solver, check)
    results = {}
    for shift in MAGNITUDES:
        upper = lower + shift
        results[shift] = (_direction(clips, tables, lower, upper, params),
                          _direction(clips, tables, upper, lower, params))
    return results


def _summary(shift, rows, params):
    flags = np.asarray(rows, dtype=np.int64)
    if flags.shape != (TRIPLES, 2, 2) or np.any((flags != 0) & (flags != 1)):
        raise ArithmeticError("Incomplete directional outcomes")
    candidate = flags[:, :, 0]
    always = flags[:, :, 1]
    below = shift < params["min_shift_samples"]
    if below and candidate.any():
        raise ArithmeticError("A subthreshold jump cannot satisfy exact paired scoring")
    result = {
        "jump_samples": shift, "directions": 2 * TRIPLES,
        "paired_successes": int(candidate.sum()), "unconditional_successes": int(always.sum()),
        "both": int((candidate * always).sum()), "neither": int(((candidate + always) == 0).sum()),
        "candidate_only": int((candidate > always).sum()),
        "unconditional_only": int((candidate < always).sum()),
        "below_min_shift": below, "forced_failures": 2 * TRIPLES if below else 0,
    }
    for i, key in enumerate(("positive", "negative")):
        result[key] = {"directions": TRIPLES, "paired_successes": int(candidate[:, i].sum()),
                       "unconditional_successes": int(always[:, i].sum())}
    return result


def run(archive: Path, params: dict, method: str = "correlation") -> dict:
    """Apply only the supplied frozen gate, using the parent study's policy grammar."""
    params = parent.validate(params)
    _check_protocol()
    if type(method) is not str or method not in ("correlation", "direct"):
        raise ValueError("Unknown numerical method")
    solver = parent.base.by_correlation if method == "correlation" else parent.base.by_direct
    results = {shift: [] for shift in MAGNITUDES}
    with ZipFile(archive) as z:
        triples = pairing(z.namelist())
        for i, ((speaker, playback, _), lower) in enumerate(zip(triples, _lags())):
            clips = (parent.base.read_clip(z, speaker), parent.base.read_clip(z, playback), None)
            rows = _triple(clips, lower, params, solver, i < CHECKS)
            for shift in MAGNITUDES:
                results[shift].append(rows[shift])
    return {
        "study": "refresh-scale-v1", "params": params, "hz": parent.base.RATE,
        "triples": TRIPLES, "speaker_proxies": 3 * TRIPLES, "active_speaker_proxies": 2 * TRIPLES,
        "reserved_positions": TRIPLES, "primary_speaker_proxies": PRIMARY, "overlap": 0,
        "unused_speakers": parent.SPEAKERS - PRIMARY - 3 * TRIPLES,
        "directions_per_magnitude": 2 * TRIPLES, "unique_tables": 2 * (len(MAGNITUDES) + 1) * TRIPLES,
        "direct_checks": 2 * (len(MAGNITUDES) + 1) * CHECKS,
        "oracle_checks": 4 * len(MAGNITUDES) * TRIPLES,
        "conditions": [_summary(shift, rows, params) for shift, rows in results.items()],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--params", required=True, help="The unchanged parent policy JSON")
    parser.add_argument("--method", choices=("correlation", "direct"), default="correlation")
    args = parser.parse_args()
    try:
        frozen_policy = parent.parse_params(args.params)
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(run(args.archive, frozen_policy, args.method), indent=2, allow_nan=False))
