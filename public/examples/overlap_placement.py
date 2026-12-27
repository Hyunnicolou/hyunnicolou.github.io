"""Does it matter where a speech interferer lands inside an isolated digit?

Replay recorded choices with Python 3.12 and NumPy 2.2.6. Place the companion
digit_probe.py in the same directory. The archive is data only.
    python overlap_placement.py fsdd-1.0.10.zip plan.json > replay.json
No model API, microphone, training service or internet connection is required.
"""

import argparse
from itertools import product
import json
from pathlib import Path
import numpy as np

if __package__:
    from . import digit_probe as probe
else:
    import digit_probe as probe

KEY = "overlap-placement-v1"
DURATIONS = (32, 48, 64)
RATIOS = (-3, 3, 9)
INSETS = (0, 1, 2)
REFERENCE = [64, 3, 0]
GRID = list(map(list, product(DURATIONS, RATIOS, INSETS)))
PARTS = ((5, 9), (10, 14), (15, 19), (0, 4), (20, 24))
TRAIN = tuple(range(25, 50))
LABELS = tuple(range(10))
HEADS = ("ordered", "pooled")


def require(test, reason):
    if not test:
        raise ValueError(reason)


def option(triple):
    require(
        type(triple) is list
        and len(triple) == 3
        and all(type(x) is int for x in triple)
        and triple in GRID,
        "Unknown placement setting",
    )
    return triple


def legal(choices):
    previous = [x["setting"] for x in choices]
    return [
        p
        for p in GRID
        if p not in previous
        and p != REFERENCE
        and (not previous or sum(a != b for a, b in zip(p, previous[-1])) == 1)
    ]


def check_choices(choices, *, complete=True):
    require(
        type(choices) is list
        and len(choices) <= 3
        and (not complete or len(choices) == 3),
        "Three distinct forecasts required for replay",
    )
    prior = []
    for action in choices:
        require(
            type(action) is dict
            and set(action) == {"setting", "forecast"}
            and type(action["forecast"]) is int
            and action["forecast"] in (-1, 0, 1)
            and option(action["setting"]) in legal(prior),
            "Unexpected move or forecast",
        )
        prior.append(action)


def peak(y, size):
    """Select the first maximum-energy contiguous crop in raw integer PCM."""
    pcm = np.rint(y * 32768).astype(np.int64)
    require(
        np.array_equal(pcm / 32768, y)
        and len(pcm) >= size > 0
        and np.max(np.abs(pcm)) <= 32768,
        "Expected 16-bit PCM and a supported duration",
    )
    sums = np.r_[np.int64(0), np.cumsum(pcm * pcm)]
    start = int((sums[size:] - sums[:-size]).argmax())
    out = y[start : start + size]
    require(bool(out.any()), "Silent interferer")
    return out


def positions(n, m, inset):
    require(
        type(inset) is int and inset in INSETS and 0 < m <= n // 2, "Overlapping pair"
    )
    begin = inset * (n // 2 - m) // 2
    end = n - m - begin
    require(begin + m <= end and end + m <= n, "Interference bounds")
    return begin, end


def place(x, noise, inset):
    """Insert the same samples into the two halves, with a separate mirror check."""
    m = len(noise)
    early, late = positions(len(x), m, inset)
    a = x.copy()
    b = x.copy()
    a[early : early + m] += noise
    b[late : late + m] += noise
    margins = (0, (len(x) // 2 - m) // 2, len(x) // 2 - m)
    offset = margins[inset]
    left = np.pad(noise, (offset, len(x) - offset - m))
    right = np.pad(noise[::-1], (offset, len(x) - offset - m))[::-1]
    require(
        np.array_equal(a, x + left) and np.array_equal(b, x + right),
        "Shift or time reversal error",
    )
    return a, b


def mix(x, crop, setting):
    ms, sir, inset = option(setting)
    require(len(crop) == 8 * ms, "Duration changed")
    energy = float(x @ x) * 10 ** (-sir / 10)
    require(energy > 0 and float(crop @ crop) > 0, "Silent signal")
    insert = crop * np.sqrt(energy / (crop @ crop))
    a, b = place(x, insert, inset)
    for z in (a, b):
        diff = z - x
        require(abs(float(diff @ diff) / energy - 1) <= 1e-10, "Energy not conserved")
    return a, b


def summary(y, other, clean, a, b):
    y, other, clean, a, b = map(np.asarray, (y, other, clean, a, b))
    require(
        all(
            v.shape == y.shape
            and v.ndim == 1
            and v.dtype.kind in "iu"
            and np.all((v >= 0) & (v < 10))
            for v in (y, other, clean, a, b)
        ),
        "Invalid predictions",
    )
    left, right, ok = a == y, b == y, clean == y
    wrong = other != y
    x = int((left & ~right).sum())
    z = int((~left & right).sum())
    n = len(y)
    values = {
        "n": n,
        "early": int(left.sum()),
        "late": int(right.sum()),
        "early_only": x,
        "late_only": z,
        "both": int((left & right).sum()),
        "neither": int((~left & ~right).sum()),
        "clean": int(ok.sum()),
        "clean_early_only": int((ok & left & ~right).sum()),
        "clean_late_only": int((ok & ~left & right).sum()),
        "different_digits": int(wrong.sum()),
        "intrusion_early": int(((a == other) & wrong).sum()),
        "intrusion_late": int(((b == other) & wrong).sum()),
        "changed_class": int((a != b).sum()),
        "net": x - z,
    }
    require(
        values["early"] - values["late"]
        == sum((int(i == k) - int(j == k)) for i, j, k in zip(a, b, y))
        == x - z,
        "Disagreement in paired counts",
    )
    return values


def combine(items):
    require(
        len(items) > 0 and all(set(x) == set(items[0]) for x in items),
        "Inconsistent statistics",
    )
    return {k: sum(x[k] for x in items) for k in items[0]}


def _features_for_head(X, head):
    require(head in HEADS, "Missing classifier")
    return X if head == "ordered" else X[:, -48:]


def _matrix(rows):
    return np.asarray(rows, dtype=np.float64)


def _predict(models, X):
    probe.check_parity(*models, X)
    return models[0].predict(X)


class Study:
    def __init__(self, archive):
        self.data = probe.read_archive(archive)
        require(
            len(self.data) == len({v.tobytes() for v in self.data.values()}) == 3000
            and all(v.any() for v in self.data.values()),
            "Duplicate or silent recording",
        )
        require(
            sorted([j for lo, hi in PARTS for j in range(lo, hi + 1)] + list(TRAIN))
            == list(range(50)),
            "Reused phase",
        )
        self.models = []
        # Compute features only on the training indices. No held-out signal is used for fitting.
        samples = {k: probe.features(v) for k, v in self.data.items() if k[2] in TRAIN}
        for i, target in enumerate(probe.SPEAKERS):
            distractor = probe.SPEAKERS[(i + 1) % 6]
            ids = [k for k in samples if k[0] not in (target, distractor)]
            require(
                len(ids) == 1000 and len({k[0] for k in ids}) == 4,
                "Wrong speaker split",
            )
            x = _matrix([samples[k] for k in ids])
            y = np.array([k[1] for k in ids])
            fitted = {}
            for head in HEADS:
                X = _features_for_head(x, head)
                fitted[head] = [
                    probe.fit(X, y, method) for method in ("normal", "reference")
                ]
                probe.check_parity(*fitted[head], X)
            self.models.append((target, distractor, fitted))

    def fold(self, fold, indices, setting):
        target, distractor, fitted = self.models[fold]
        size = setting[0] * 8
        target_ids = list(product(indices, LABELS))
        labels = np.repeat([digit for _, digit in target_ids], 10)
        mask = np.tile(LABELS, len(target_ids))
        require(
            np.array_equal(
                np.bincount(labels * 10 + mask, minlength=100),
                np.full(100, len(indices)),
            ),
            "Unbalanced masking labels",
        )
        crops = {(i, d): peak(self.data[distractor, d, i], size) for i, d in target_ids}
        clean = []
        pairs = []
        for i, d in target_ids:
            x = self.data[target, d, i]
            clean.append(probe.features(x))
            silence = place(x, np.zeros(size), setting[-1])
            require(all(np.array_equal(x, z) for z in silence), "Bad zero condition")
            for m in LABELS:
                a, b = mix(x, crops[i, m], setting)
                pairs.append(probe.features(a))
                pairs.append(probe.features(b))
        # Remove the target, its level and its duration. Repeat each resulting probe
        # with all ten possible labels. 10% follows from class balance alone.
        null = []
        for z in crops.values():
            for sample in place(np.zeros(4000), z / np.linalg.norm(z), setting[-1]):
                null.append(probe.features(sample))
        fields = {}
        A, B, C = map(_matrix, (clean, pairs, null))
        for head in HEADS:
            model = fitted[head]
            c = _predict(model, _features_for_head(A, head))
            f = _predict(model, _features_for_head(B, head)).reshape(-1, 2)
            t = _predict(model, _features_for_head(C, head)).reshape(
                len(indices), 10, 2
            )
            counts = []
            for pos in (0, 1):
                answers = np.repeat(t[:, :, pos][:, None, :], 10, axis=1).reshape(-1)
                counts.append(int((answers == labels).sum()))
            require(counts == [len(labels) // 10] * 2, "Unbalanced silent-carrier test")
            totals = summary(labels, mask, np.repeat(c, 10), f[:, 0], f[:, 1])
            totals.update({"null_early": counts[0], "null_late": counts[1]})
            fields[head] = totals
        return {"rotation": fold + 1, **fields}

    def block(self, index, setting):
        option(setting)
        require(type(index) is int and 0 <= index < len(PARTS), "Unknown phase")
        lo, hi = PARTS[index]
        folds = [self.fold(i, range(lo, hi + 1), setting) for i in range(6)]
        return {
            "block": index + 1,
            "indices": [lo, hi],
            "setting": setting,
            "rotations": folds,
            "scores": {head: combine([f[head] for f in folds]) for head in HEADS},
        }


def select(rows):
    require(
        len(rows) == 3 and [r["block"] for r in rows] == [1, 2, 3],
        "Incomplete development data",
    )
    return max(range(3), key=lambda i: abs(rows[i]["scores"]["ordered"]["net"]))


def collapse(blocks):
    require(
        [r["block"] for r in blocks] == [4, 5]
        and blocks[0]["setting"] == blocks[1]["setting"],
        "Wrong confirmation data",
    )
    return {
        "scores": {h: combine([x["scores"][h] for x in blocks]) for h in HEADS},
        "rotations": [
            {
                "rotation": i + 1,
                **{h: combine([x["rotations"][i][h] for x in blocks]) for h in HEADS},
            }
            for i in range(6)
        ],
        "blocks": blocks,
    }


def assemble(choices, development, winner, confirm, baseline):
    check_choices(choices)
    require(
        select(development) == winner
        and all(a["setting"] == r["setting"] for a, r in zip(choices, development))
        and confirm[0]["setting"] == choices[winner]["setting"]
        and baseline[0]["setting"] == REFERENCE,
        "Unregistered condition",
    )
    test = collapse(confirm)
    fixed = collapse(baseline)
    p = test["scores"]["ordered"]
    return {
        "study": KEY,
        "training_recordings_per_rotation": 1000,
        "solver_agreement": True,
        "max_relative_energy_tolerance": 1e-10,
        "choices": choices,
        "development": development,
        "chosen_round": winner + 1,
        "selected": test,
        "fixed": fixed,
        "primary": {"difference": p["net"], "n": p["n"], "fraction": p["net"] / p["n"]},
    }


def replay(archive, choices):
    check_choices(choices)
    rig = Study(archive)
    dev = [rig.block(i, c["setting"]) for i, c in enumerate(choices)]
    picked = select(dev)
    test = [rig.block(i, choices[picked]["setting"]) for i in (3, 4)]
    fixed = [rig.block(i, REFERENCE) for i in (3, 4)]
    return assemble(choices, dev, picked, test, fixed)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("archive", type=Path)
    cli.add_argument("plan", type=Path)
    args = cli.parse_args()
    plan = json.loads(args.plan.read_text(encoding="utf-8"))
    require(plan["id"] == KEY, "Unexpected protocol")
    print(json.dumps(replay(args.archive, plan["choices"]), indent=2, allow_nan=False))
