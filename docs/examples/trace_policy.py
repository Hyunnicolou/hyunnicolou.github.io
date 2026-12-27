"""Post hoc replay of disagreements in the paired delay experiment.

Run beside refresh_policy.py and delay_recovery.py with the original params.
This check shares the recordings, assignment, lag pairs and correlation routine.
It reconstructs the two decisions using a separate loop, explicit sorting
and exact rational comparisons. It neither tunes a policy nor changes the score.
Data credit: Pete Warden, Speech Commands, CC BY 4.0, TensorFlow mini subset.
https://www.tensorflow.org/tutorials/audio/simple_audio
"""
import argparse
from collections import Counter
from fractions import Fraction
import json
from pathlib import Path
from zipfile import ZipFile

if __package__:
    from . import refresh_policy as rp
else:
    import refresh_policy as rp


def decisions(clips, d, stage):
    a, b = stage
    s, x = clips
    observed = s[a:b] + x[a-d:b-d]
    scores = rp.base.by_correlation(observed, x[a-rp.SEARCH:b])
    ordered = sorted(range(len(scores)), key=lambda idx: (scores[idx], idx))
    best, second = ordered[:2]
    raw = int(observed @ observed)
    unique = scores[best] < scores[second]
    fit = bool(unique and scores[best] < raw)
    return best, fit, scores


def checked(old, trial, params):
    best, fit, costs = trial
    if not fit:
        return old, "invalid"
    if best == old:
        return old, "same"
    if abs(best-old) < params["min_shift_samples"]:
        return old, "small_shift"
    change = Fraction(int(costs[old]-costs[best]), int(costs[old]))
    if change < Fraction(params["min_gain_bps"], 10000):
        return old, "small_gain"
    return best, "changed"


def run(archive, params):
    params = rp.validate(params)
    summary = Counter()
    missed, rescued = Counter(), Counter()
    with ZipFile(archive) as z:
        for triple, lags in zip(rp.pairing(z.namelist()), rp.lag_pairs(), strict=True):
            clips = tuple(rp.base.read_clip(z, k) for k in triple[:2])
            finals = {d:decisions(clips, d, rp.DECIDE) for d in lags}
            for start, end in (lags, lags[::-1]):
                initial, fit, _ = decisions(clips, start, rp.START)
                old = initial if fit else 0
                base = old == start == finals[start][0] and finals[end][0] == end
                a, why_a = checked(old, finals[start], params)
                b, why_b = checked(old, finals[end], params)
                choice = a == old == start and b == end
                if base and choice:
                    summary["both"] += 1
                elif choice:
                    summary["candidate_only"] += 1
                    rescued[why_a] += 1
                elif base:
                    summary["unconditional_only"] += 1
                    missed[why_b] += 1
                else:
                    summary["neither"] += 1
    if sum(summary.values()) != 960:
        raise ValueError("Incomplete diagnostic")
    return {"same_study": "refresh-policy-v1", "params": params, "paired": dict(summary),
            "rescues_stable_reasons": dict(rescued), "misses_jump_reasons": dict(missed)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--params", required=True, help="The original policy in JSON")
    args = parser.parse_args()
    print(json.dumps(run(args.archive, rp.parse_params(args.params)), indent=2, allow_nan=False))
