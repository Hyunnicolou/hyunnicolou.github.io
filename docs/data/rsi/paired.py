"""Reproduce the matched transfer estimates from counts of score patterns.
Python 3.10+ and NumPy. Save the matched analysis file next to this script.
Run python paired.py matched-patterns.json
No model, credentials, item identifiers or network access are required.
"""
import itertools
import json
import math
import sys
from pathlib import Path

import numpy as np


def unpack(table):
    """Reconstruct the joint scores up to an arbitrary permutation within each suite."""
    labels = table["models"]
    pairs = table["seeds"]
    names = [f"{seed}_{arm}_{k}" for seed in pairs
             for k in (2, 5) for arm in ("frozen", "updated")]
    assert labels == ["base"] + names
    data = []
    for name in table["suites"]:
        block = table["profiles"][name]
        freq = np.array([row[0] for row in block], dtype=int)
        values = np.asarray([row[1:] for row in block], dtype=float)
        assert min(freq) > 0 and sum(freq) == table["items_per_suite"]
        assert values.shape[1] == len(labels)
        assert np.isfinite(values).all() and np.all((0 <= values) & (values <= 1))
        if name != "DocVQA":
            assert np.array_equal(values, values.round())
        data.append(np.repeat(values, freq, axis=0))
    scores = np.stack(data).transpose(2, 0, 1)
    return scores[0], scores[1:].reshape(len(pairs), 4, *scores.shape[1:])


def contrasts(base, scores):
    f2, u2, f5, u5 = scores.transpose(1, 0, 2, 3)
    return dict(step5=u5-f5, step2=u2-f2, change=(u5-f5)-(u2-f2),
                frozen5=f5-base, updated5=u5-base, frozen2=f2-base, updated2=u2-base,
                frozen_gain=f5-f2, updated_gain=u5-u2)


def crossed_bootstrap(deltas, draws, random_seed):
    """Whole seed pairs and shared items. The suite list stays fixed in every draw."""
    x = np.stack(list(deltas.values()))
    d, s, b, n = x.shape
    rng = np.random.default_rng(random_seed)
    result = np.empty((draws, d))
    for start in range(0, draws, 128):
        m = min(128, draws-start)
        counts = rng.multinomial(s, np.ones(s)/s, size=m)
        means = np.zeros((m, d, s))
        for j in range(b):
            items = rng.multinomial(n, np.ones(n)/n, size=m)
            means += (items @ x[:, :, j].reshape(d*s, n).T).reshape(m, d, s)
        result[start:start+m] = np.einsum("mds,ms->md", means, counts) * (100/(b*n*s))
    return result.T


def sign_flip_sensitivity(seed_means):
    """Two-sided sign flips, conditional on these items and sign symmetry."""
    v = np.asarray(seed_means)
    assert len(v) <= 16
    flips = np.array(list(itertools.product([-1, 1], repeat=len(v))), dtype=float)
    return float(np.mean(np.abs(flips @ v) >= abs(v.sum()) - 1e-10))


def summary(table):
    base, scores = unpack(table)
    deltas = contrasts(base, scores)
    boots = crossed_bootstrap(deltas, table["draws"], table["resampling_seed"])
    results = {}
    for (key, z), dist in zip(deltas.items(), boots):
        seeds = 100*z.mean(axis=(1, 2))
        suites = 100*z.mean(axis=(0, 2))
        overall = float(seeds.mean())
        row = dict(estimate_pp=overall, ci95_pp=np.quantile(dist, [.025, .975]).tolist(),
                   seed_pp=seeds.tolist(), suite_pp=suites.tolist(),
                   wins=int((z > 0).sum()), losses=int((z < 0).sum()), ties=int((z == 0).sum()),
                   mean_gain=float(np.maximum(z, 0).sum()/len(seeds)),
                   mean_loss=float(np.minimum(z, 0).sum()/len(seeds)),
                   omit_suite_pp=((suites.sum()-suites)/(len(suites)-1)).tolist(),
                   sign_flip=sign_flip_sensitivity(seeds))
        if len(seeds) > 1:
            row.update(omit_seed_pp=((seeds.sum()-seeds)/(len(seeds)-1)).tolist(),
                       seed_sd_pp=float(seeds.std(ddof=1)))
        results[key] = row
    by_arm = 100*scores.mean(axis=(0, 2, 3))
    means = dict(zip(["frozen2", "updated2", "frozen5", "updated5"], by_arm.tolist()))
    means["base"] = float(100*base.mean())
    return dict(means=means, comparisons=results)


if __name__ == "__main__":
    file = Path(sys.argv[1] if len(sys.argv)>1 else "matched-patterns.json")
    print(json.dumps(summary(json.loads(file.read_text(encoding="utf-8"))),
                     indent=2, allow_nan=False))
