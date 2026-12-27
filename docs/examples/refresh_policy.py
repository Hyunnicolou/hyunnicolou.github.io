"""Blind selection of one delay-refresh gate on an exploratory speech task.

Requires Python 3.10+, NumPy 2.2.6 and the companion delay_recovery.py.
Use the same directory for both scripts. Pass --params with the exact JSON
object frozen by the study journal before the first evaluation. The direct
method is a numerical reproduction of that policy on the same examples.

Data attribution: Pete Warden, Speech Commands, CC BY 4.0, TensorFlow subset.
https://arxiv.org/abs/1804.03209
https://www.tensorflow.org/tutorials/audio/simple_audio
https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip

This scorer contains no model client, network requests or proposal search.
The outer journal owns the one-policy lock. A local replay is not new evidence.
"""

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np

if __package__:
    from . import delay_recovery as base
else:
    import delay_recovery as base


SHIFTS = (1, 4, 16, 32)
GAINS = (0, 250, 1000, 2500)
KEYS = ("min_shift_samples", "min_gain_bps")
SEARCH = 320
START = (3200, 4800)
SWITCH = 5600
DECIDE = (6400, 8000)
SCORE = (9600, 12800)
LOW_LAG = (24, 248)
JUMP = 48
TRIPLES = 480
SPEAKERS = 1750
CHECKS = 4
PAIR_SEED = 59239
LAG_SEED = 81913
BOOT_SEED = 37597
RESAMPLES = 2000
CONDITIONS = ("stable", "jump", "unrelated")
POLICIES = ("frozen", "unconditional", "candidate")
REASONS = ("no_improvement", "ambiguous", "same_lag", "small_shift", "small_gain", "accepted")


def schema() -> dict:
    """Return a fresh copy of the complete proposal grammar."""
    return {
        "type": "object",
        "properties": {key: {"type": "integer", "enum": list(options)}
                       for key, options in zip(KEYS, (SHIFTS, GAINS))},
        "required": list(KEYS),
        "additionalProperties": False,
    }


def validate(params: dict) -> dict:
    """Reject coercion, booleans, implicit defaults and unrecognized settings."""
    if (type(params) is not dict or len(params) != 2
            or any(type(k) is not str for k in params) or set(params) != set(KEYS)):
        raise ValueError("Expected exactly two registered policy keys")
    clean = {}
    for key, options in zip(KEYS, (SHIFTS, GAINS)):
        value = params[key]
        if type(value) is not int or value not in options:
            raise ValueError("Expected a registered integer setting")
        clean[key] = value
    return clean


def parse_params(text: str) -> dict:
    """Parse a raw JSON proposal without collapsing duplicate keys."""
    def unique(pairs):
        if len(pairs) != len(dict(pairs)):
            raise ValueError("Duplicate policy key")
        return dict(pairs)

    if type(text) is not str or len(text) > 512:
        raise ValueError("Expected a compact policy object")
    try:
        return validate(json.loads(text, object_pairs_hook=unique))
    except (ValueError, TypeError, RecursionError):
        raise ValueError("Invalid policy JSON") from None


def pairing(names):
    records = defaultdict(list)
    counts = Counter()
    for name in sorted(names):
        p = Path(name)
        if not name.startswith("mini_speech_commands/") or p.suffix != ".wav":
            continue
        prefix, separator, _ = p.stem.partition("_nohash_")
        if (len(p.parts) != 3 or p.parent.name not in base.WORDS or not separator
                or not prefix or p.as_posix() != name):
            raise ValueError("Unexpected recording metadata")
        records[prefix].append(name)
        counts[p.parent.name] += 1
    if (counts != Counter({label: 1000 for label in base.WORDS}) or len(records) != SPEAKERS
            or sum(len(set(group)) for group in records.values()) != 8000):
        raise ValueError("Expected the eight-class mini Speech Commands archive")
    rng = np.random.Generator(np.random.PCG64(PAIR_SEED))
    ids = sorted(records)
    selected = []
    for index in rng.permutation(len(ids))[:3 * TRIPLES]:
        group = records[ids[index]]
        selected.append(group[rng.integers(len(group))])
    return [tuple(selected[i:i + 3]) for i in range(0, len(selected), 3)]


def lag_pairs():
    rng = np.random.Generator(np.random.PCG64(LAG_SEED))
    lags = rng.integers(LOW_LAG[0], LOW_LAG[1] + 1, size=TRIPLES)
    return [(int(a), int(a) + JUMP) for a in lags]


def _fit(mixture, context, solver, verify):
    """Fit from the mixed signal and reference context only."""
    loss = solver(mixture, context)
    if loss.shape != (SEARCH + 1,) or np.any(loss < 0):
        raise ArithmeticError("Invalid lag loss")
    if verify:
        other = base.by_direct if solver is base.by_correlation else base.by_correlation
        if not np.array_equal(loss, other(mixture, context)):
            raise ArithmeticError("Independent lag search disagrees")
    return loss, base.energy(mixture)


def _window(clips, lag, window, unrelated, solver, verify):
    near, playback, wrong = clips
    a, b = window
    speech = near[a:b]
    echo = playback[a - lag:b - lag]
    reference = wrong if unrelated else playback
    loss, raw = _fit(speech + echo, reference[a - SEARCH:b], solver, verify)
    return loss, raw, bool(np.any(speech) and np.any(echo))


def _gate(old, loss, raw, params):
    """Only decision-window costs, initial estimate and registered policy enter."""
    best = int(np.argmin(loss))
    minimum = int(loss[best])
    if minimum >= raw:
        return old, "no_improvement"
    if np.count_nonzero(loss == minimum) != 1:
        return old, "ambiguous"
    if best == old:
        return old, "same_lag"
    if abs(best - old) < params["min_shift_samples"]:
        return old, "small_shift"
    prior = int(loss[old])
    if 10000 * (prior - minimum) < params["min_gain_bps"] * prior:
        return old, "small_gain"
    return best, "accepted"


def _select(clips, lags, params, solver, verify):
    """Decide both directions from prefixes ending before any scoring samples."""
    prefixes = tuple(clip[:DECIDE[1]] for clip in clips)
    # One pair of initial estimates. Both counterfactuals share each estimate.
    initial = []
    for lag in lags:
        first, raw, present = _window(prefixes, lag, START, False, solver, verify)
        old, reason = base.decide(first, raw, 0)
        initial.append((old, reason, present))
    # A jump ends at the other direction's stable delay. Reuse that exact
    # second-window input within each triple, without reusing any future samples.
    windows = {(lag, bad): _window(prefixes, lag, DECIDE, bad, solver, verify)
               for lag in lags for bad in (False, True)}
    decisions = []
    for i, (old, first_reason, present) in enumerate(initial):
        branches = {}
        for condition in CONDITIONS:
            end = lags[1 - i] if condition == "jump" else lags[i]
            costs, raw, active = windows[end, condition == "unrelated"]
            chosen, reason = _gate(old, costs, raw, params)
            estimates = {"frozen": old, "unconditional": int(np.argmin(costs)), "candidate": chosen}
            branches[condition] = (end, estimates, reason, active)
        decisions.append((lags[i], old, first_reason, present, branches))
    return decisions


def _score(clips, lag, estimates):
    """Measure untouched waveform samples. Clean near speech is scorer-only."""
    near, playback, _ = clips
    a, b = SCORE
    speech = near[a:b]
    echo = playback[a - lag:b - lag]
    mic = speech + echo
    oracle = playback[np.arange(a, b) - lag]
    if not np.array_equal(mic - oracle, speech):
        raise ArithmeticError("Oracle mismatch")
    raw = base.energy(echo)
    errors = {}
    for name, estimate in estimates.items():
        copy = playback[a - estimate:b - estimate]
        residual = mic - copy - speech
        error = int((residual * residual).sum(dtype=np.int64))
        if error != raw + base.energy(copy) - 2 * int(echo @ copy):
            raise ArithmeticError("Waveform score mismatch")
        errors[name] = error
    return raw, errors, bool(raw > 0 and np.any(speech))


def _new_case(name):
    row = {"condition": name, "trials": 0, "both_nonzero_decision": 0,
           "both_nonzero_evaluation": 0, "zero_echo_evaluation": 0,
           "untreated_energy": 0, "oracle_energy": 0, "decisions": dict.fromkeys(REASONS, 0)}
    for policy in POLICIES:
        row[policy] = dict.fromkeys(("changes", "exact", "false_resets", "corrective_changes",
                                     "harmful_changes", "missed_jumps", "wrong_target",
                                     "error_energy", "worse_than_untreated"), 0)
    return row


def _record(row, clips, old, branch):
    end, estimates, reason, active = branch
    raw, errors, score_active = _score(clips, end, estimates)
    row["trials"] += 1
    row["both_nonzero_decision"] += int(active)
    row["both_nonzero_evaluation"] += int(score_active)
    row["zero_echo_evaluation"] += int(raw == 0)
    row["untreated_energy"] += raw
    row["decisions"][reason] += 1
    jump = row["condition"] == "jump"
    for policy, estimate in estimates.items():
        stats = row[policy]
        changed, exact = estimate != old, estimate == end
        stats["changes"] += int(changed)
        stats["exact"] += int(exact)
        stats["false_resets"] += int(not jump and changed)
        stats["corrective_changes"] += int(changed and exact)
        stats["harmful_changes"] += int(changed and old == end)
        stats["missed_jumps"] += int(jump and not changed)
        stats["wrong_target"] += int(changed and not exact)
        stats["error_energy"] += errors[policy]
        stats["worse_than_untreated"] += int(errors[policy] > raw)


def _successes(start, old, branches):
    """An initial error counts as failure in every policy's paired score."""
    end, jump_actions, _, _ = branches["jump"]
    stable_actions = branches["stable"][1]
    return [int(start == old == stable_actions[p] and jump_actions[p] == end != old)
            for p in POLICIES]


def _primary(outcomes):
    # Rows are independent speaker triples. Keep both directions and all
    # policies within a triple together throughout paired resampling.
    x = np.asarray(outcomes, dtype=np.int64).reshape(TRIPLES, 2, 3)
    frozen, always, candidate = x.transpose(2, 0, 1)
    if frozen.any():
        raise ArithmeticError("Frozen lag cannot satisfy both counterfactuals")
    difference = (candidate - always).sum(axis=1)
    rng = np.random.Generator(np.random.PCG64(BOOT_SEED))
    draw = rng.integers(TRIPLES, size=(RESAMPLES, TRIPLES))
    values = difference[draw].mean(axis=1) / 2
    n = candidate.size
    return {
        "trials": int(n), "paired_successes": int(candidate.sum()),
        "unconditional_successes": int(always.sum()), "frozen_successes": int(frozen.sum()),
        "candidate_only": int((candidate > always).sum()),
        "unconditional_only": int((candidate < always).sum()),
        "both": int((candidate * always).sum()), "neither": int(((candidate + always) == 0).sum()),
        "paired_success_rate": round(int(candidate.sum()) / n, 8),
        "unconditional_success_rate": round(int(always.sum()) / n, 8),
        "paired_gain": round(int(difference.sum()) / n, 8),
        "triplet_interval": [round(float(v), 8) for v in np.quantile(values, (0.025, 0.975))],
    }


def _finish(cases):
    for row in cases.values():
        n = row["trials"]
        if (n != 2 * TRIPLES or sum(row["decisions"].values()) != n
                or row["decisions"]["accepted"] != row["candidate"]["changes"]):
            raise ArithmeticError("Incomplete decisions")
        if row["untreated_energy"] <= 0:
            raise ArithmeticError("Undefined pooled echo ratio")
        for policy in POLICIES:
            result = row[policy]
            if result["changes"] != result["corrective_changes"] + result["wrong_target"]:
                raise ArithmeticError("Incomplete reset accounting")
            result["energy_ratio"] = round(result["error_energy"] / row["untreated_energy"], 8)
    fixed, jump, unrelated = (cases[c] for c in CONDITIONS)
    if (len({c["untreated_energy"] for c in cases.values()}) != 1
            or fixed["unconditional"]["error_energy"] != jump["unconditional"]["error_energy"]
            or fixed["unconditional"]["exact"] != jump["unconditional"]["exact"]
            or fixed["frozen"] != unrelated["frozen"]):
        raise ArithmeticError("Counterfactual control mismatch")


def run(archive: Path, params: dict, *, method: str = "correlation") -> dict:
    """Evaluate one already-committed policy. This function does not select a policy."""
    selected = validate(params)
    if type(method) is not str or method not in ("correlation", "direct"):
        raise ValueError("Unknown implementation")
    solver = base.by_correlation if method == "correlation" else base.by_direct
    if (base.RATE != 16000 or base.MAX_LAG != SEARCH
            or not (SEARCH <= START[0] < START[1] <= SWITCH <= DECIDE[0] - SEARCH
                    < DECIDE[1] <= SCORE[0] - SEARCH < SCORE[1] <= base.RATE)):
        raise ValueError("Incompatible windows or companion module")
    initial = dict.fromkeys(("accepted", "ambiguous", "no_improvement", "exact", "both_nonzero"), 0)
    cases = {name: _new_case(name) for name in CONDITIONS}
    outcomes = []
    with ZipFile(archive) as z:
        triples = pairing(z.namelist())
        if len(triples) != TRIPLES:
            raise ValueError("Missing triples")
        for i, (names, lags) in enumerate(zip(triples, lag_pairs())):
            clips = tuple(base.read_clip(z, name) for name in names)
            actions = _select(clips, lags, selected, solver, i < CHECKS)
            for start, old, reason, active, branches in actions:
                initial[reason] += 1
                initial["exact"] += int(old == start)
                initial["both_nonzero"] += int(active)
                for name, branch in branches.items():
                    _record(cases[name], clips, old, branch)
                outcomes.append(_successes(start, old, branches))
    _finish(cases)
    return {
        "study": "refresh-policy-v1", "params": selected, "data": "mini_speech_commands",
        "hz": base.RATE, "speaker_proxies": SPEAKERS, "triples": TRIPLES,
        "unused_speakers": SPEAKERS - 3 * TRIPLES, "trials_per_condition": 2 * TRIPLES,
        "calibration_half_open": list(START), "decision_half_open": list(DECIDE),
        "evaluation_half_open": list(SCORE), "switch_sample": SWITCH,
        "search_inclusive": [0, SEARCH], "low_lag_inclusive": list(LOW_LAG),
        "delta_samples": JUMP, "resamples": RESAMPLES, "resampling_seed": BOOT_SEED,
        "pairing_seed": PAIR_SEED, "lag_seed": LAG_SEED,
        "unique_tables": 6 * TRIPLES, "direct_checks": 6 * CHECKS,
        "oracle_checks": 2 * TRIPLES * len(CONDITIONS),
        "initial": initial, "primary": _primary(outcomes), "conditions": list(cases.values()),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--params", required=True, help="The frozen two-integer JSON object")
    parser.add_argument("--method", choices=("correlation", "direct"), default="correlation")
    args = parser.parse_args()
    try:
        policy = parse_params(args.params)
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(run(args.archive, policy, method=args.method), indent=2, allow_nan=False))
