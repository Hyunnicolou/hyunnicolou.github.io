"""Cache identity with continuous prefix slots. CPU only, Python 3.10+, NumPy 2.2.6.

Pass --seed with the integer committed in the study journal before evaluation.
Run both --method sequence and --method token on that same seed.

Routing definitions follow Li and Li (2026), sections 2.2 and D.5.
https://arxiv.org/html/2612.41143v1
The random decoder, input interventions and checks below are original.
No trained weights, files, audio recordings, tokenizers or network calls.
"""

import argparse
from itertools import combinations, product
import json
import math
from typing import NamedTuple

import numpy as np


WIDTH, VOCAB, POSITIONS = 16, 32, 14
PASSES, LAYERS, PROBES = 4, 2, 4
MODELS, GROUP_SIZE = 8, 8
SLOTS = (2, 4, 6)
RECEIVER = "1131"
DONORS = ("1133", "1113")
MISMATCH_ATOL = 1e-9
REPLICATION_ATOL = 1e-10


class Model(NamedTuple):
    words: np.ndarray
    positions: np.ndarray
    layers: tuple
    head: np.ndarray


def policies():
    """One common historical source per pass, with no reads from later passes."""
    options = [range(1, r + 1) for r in range(1, PASSES + 1)]
    return ["".join(map(str, s)) for s in product(*options) if len(set(s)) == 2]


def writer_key(policy):
    """The first pass and j are retained. Read s_j at one-based position j."""
    j = int(max(policy))
    return f"{j}:{policy[j - 1]}"


def classes():
    groups = {}
    for policy in policies():
        groups.setdefault(writer_key(policy), []).append(policy)
    result = dict(sorted(groups.items()))
    sizes = {k: len(v) for k, v in result.items()}
    if sizes != {"2:1": 3, "2:2": 4, "3:1": 1, "3:3": 2, "4:4": 1}:
        raise ArithmeticError("Unexpected structural partition")
    return result


def _rng(seed, model, stream, index):
    entropy = np.random.SeedSequence([seed, model, stream, index])
    return np.random.Generator(np.random.PCG64(entropy))


def _weights(seed, model):
    rng = _rng(seed, model, 0, 0)

    def matrix(in_dim, out_dim):
        return rng.standard_normal((in_dim, out_dim)) / math.sqrt(in_dim)

    words = rng.standard_normal((VOCAB, WIDTH))
    positions = 0.25 * rng.standard_normal((POSITIONS, WIDTH))
    layer = []
    for _ in range(LAYERS):
        attention = tuple(matrix(WIDTH, WIDTH) for _ in range(4))
        layer.append((*attention, matrix(WIDTH, WIDTH * 2), matrix(WIDTH * 2, WIDTH)))
    return Model(words, positions, tuple(layer), matrix(WIDTH, VOCAB))


def _expand(model, ids, vectors):
    # The visible prefix [1, t0, 3, t1, 2] uses 3 only as an expansion marker.
    prefix = np.concatenate((model.words[[1, ids[0]]], vectors, model.words[[ids[1], 2]]))
    n = len(prefix)
    return (prefix + model.positions[:n],
            model.words[ids[2:]] + model.positions[n:n + PROBES])


def _fixtures(seed):
    for m in range(MODELS):
        model = _weights(seed, m)
        for block, slots in enumerate(SLOTS):
            batch = []
            for i in range(GROUP_SIZE):
                rng = _rng(seed, m, 1, block * GROUP_SIZE + i)
                ids = rng.integers(4, VOCAB, size=2 + PROBES)
                original, changed = rng.standard_normal((2, slots, WIDTH))
                prefix, probes = _expand(model, ids, original)
                replacement, same_probes = _expand(model, ids, changed)
                if not np.array_equal(probes, same_probes) or np.array_equal(prefix, replacement):
                    raise ArithmeticError("Invalid continuous-slot intervention")
                batch.append((prefix, replacement, probes))
            yield model, *(np.stack(col) for col in zip(*batch))


def _check_inputs(x, policy, past):
    if policy not in policies():
        raise ValueError("Expected a four-pass, two-source policy")
    if (x.ndim != 3 or x.shape[0] < 1 or x.shape[1] < 1 or x.shape[2] != WIDTH
            or x.dtype != np.float64 or not np.isfinite(x).all()):
        raise ValueError("Expected finite float64 [batch, position, width] input")
    if past is None:
        return 0
    if set(past) != set(map(int, policy)):
        raise ValueError("Cannot substitute different retained pass IDs")
    length = past[1].shape[3]
    for value in past.values():
        if (value.shape != (len(x), LAYERS, 2, length, WIDTH)
                or value.dtype != np.float64 or not np.isfinite(value).all()):
            raise ValueError("Invalid cached prefix")
    return length


def by_sequence(model, x, policy, past=None):
    """Unroll passes over the entire sequence. Self attention is a separate column.

    Stored blocks use [request, layer, K or V, position, channel]. Only new
    positions are returned. Inputs already include absolute position vectors.
    """
    left = _check_inputs(x, policy, past)
    steps = x.shape[1]
    strict = np.arange(left + steps)[None, :] < (left + np.arange(steps))[:, None]
    writes = {}
    h = x
    sources = tuple(map(int, policy))

    def rms(v):
        return v / np.sqrt((v * v).mean(axis=-1, keepdims=True) + 1e-6)

    for r, src in enumerate(sources, start=1):
        fresh = []
        for layer, (wq, wk, wv, wo, w1, w2) in enumerate(model.layers):
            z = rms(h)
            q, k, v = z @ wq, z @ wk, z @ wv
            own = np.stack((k, v), axis=1)
            fresh.append(own)
            history = own if src == r else writes[src][:, layer]
            if past is not None:
                history = np.concatenate((past[src][:, layer], history), axis=2)
            keys, values = history[:, 0], history[:, 1]
            # Only previous positions may use the selected historical source.
            left_logits = np.where(strict, q @ keys.swapaxes(-2, -1), -np.inf)
            diagonal = (q * k).sum(axis=-1, keepdims=True)
            scores = np.concatenate((left_logits, diagonal), axis=-1) / math.sqrt(WIDTH)
            weights = np.exp(scores - scores.max(axis=-1, keepdims=True))
            weights /= weights.sum(axis=-1, keepdims=True)
            mixed = weights[:, :, :-1] @ values + weights[:, :, -1:] * v
            h = h + 0.5 * (mixed @ wo)
            h = h + 0.5 * (np.tanh(rms(h) @ w1) @ w2)
        if r in sources:
            writes[r] = np.stack(fresh, axis=1)
    return rms(h) @ model.head, writes


def by_token(model, x, policy, past=None):
    """Append one position at a time. Attention sees only its actual history."""
    left = _check_inputs(x, policy, past)
    n, steps, width = x.shape
    state = {}
    for slot in set(map(int, policy)):
        buf = np.empty((n, LAYERS, 2, left + steps, width), dtype=np.float64)
        if past is not None:
            buf[:, :, :, :left] = past[slot]
        state[slot] = buf
    logits = []

    def unit(h):
        square = np.einsum("bd,bd->b", h, h) / WIDTH
        return h * (1.0 / np.sqrt(square + 1e-6))[:, None]

    def project(h, w):
        return np.einsum("bd,dh->bh", h, w)

    for t in range(steps):
        i = left + t
        h = x[:, t]
        for r, letter in enumerate(policy, start=1):
            src = int(letter)
            for layer, (wq, wk, wv, wo, w1, w2) in enumerate(model.layers):
                z = unit(h)
                q = project(z, wq)
                k, v = project(z, wk), project(z, wv)
                # The token's own pair is freshly projected even when src < r.
                block = state[src][:, layer]
                keys = np.concatenate((block[:, 0, :i], k[:, None, :]), axis=1)
                values = np.concatenate((block[:, 1, :i], v[:, None, :]), axis=1)
                if r in state:
                    state[r][:, layer, 0, i] = k
                    state[r][:, layer, 1, i] = v
                attention = np.einsum("bd,btd->bt", q, keys) / math.sqrt(width)
                probs = np.exp(attention - np.max(attention, axis=1)[:, None])
                probs /= probs.sum(axis=1)[:, None]
                mixed = np.einsum("bt,btd->bd", probs, values)
                h = h + project(mixed, wo) * 0.5
                h = h + project(np.tanh(project(unit(h), w1)), w2) * 0.5
        logits.append(project(unit(h), model.head))
    return np.stack(logits, axis=1), {r: b[:, :, :, left:] for r, b in state.items()}


def _empty(logits=True):
    result = {"n": 0, "mismatches": 0, "max_abs_error": 0.0}
    if logits:
        result["top1_changes"] = 0
    return result


def _add(target, delta, changed=None):
    if delta.ndim != 1 or not np.isfinite(delta).all():
        raise ArithmeticError("Invalid request errors")
    target["n"] += len(delta)
    target["mismatches"] += int(np.count_nonzero(delta > MISMATCH_ATOL))
    target["max_abs_error"] = max(target["max_abs_error"], float(delta.max()))
    if changed is not None:
        target["top1_changes"] += int(np.count_nonzero(changed))


def _compare(target, baseline, trial):
    """One event per request even when several later probes disagree."""
    if baseline.shape != trial.shape or baseline.ndim != 3:
        raise ArithmeticError("Incompatible readouts")
    delta = np.abs(baseline - trial).max(axis=(1, 2))
    changed = (baseline.argmax(axis=2) != trial.argmax(axis=2)).any(axis=1)
    _add(target, delta, changed)


def _inspect(target, blocks):
    # Unequal pass IDs do not describe the same slots. Count those pairs separately.
    for one, two in combinations(blocks, 2):
        first, second = blocks[one][1], blocks[two][1]
        if first.keys() != second.keys():
            target["different_slots_pairs"] += len(first[1])
            continue
        errors = [np.max(np.abs(first[k] - second[k]), axis=(1, 2, 3, 4)) for k in first]
        group = "within_class" if writer_key(one) == writer_key(two) else "across_class_same_slots"
        _add(target[group], np.maximum.reduce(errors))


def _conditions():
    rows = []
    for donor in DONORS:
        match = writer_key(donor) == writer_key(RECEIVER)
        for change in (False, True):
            label = ("same_class" if match else "other_class")
            label += "_changed_vectors" if change else "_same_vectors"
            rows.append({"condition": label, "donor": donor, "same_class": match,
                         "changed_vectors": change, "terminal": _empty(),
                         "probes": [_empty() for _ in range(PROBES)], "later": _empty()})
    return rows


def _evaluate(fixtures, kernel):
    rows = _conditions()
    structure = {"within_class": _empty(False), "across_class_same_slots": _empty(False),
                 "different_slots_pairs": 0}
    control = _empty()
    n = 0
    for model, original, replacement, forced in fixtures:
        if (original.shape != replacement.shape or forced.shape != (len(original), PROBES, WIDTH)
                or not np.array_equal(original[:, :2], replacement[:, :2])
                or not np.array_equal(original[:, -2:], replacement[:, -2:])
                or not (original != replacement).any(axis=(1, 2)).all()):
            raise ArithmeticError("Unmatched probe fixture")
        n += len(original)
        cold, _ = kernel(model, np.concatenate((original, forced), axis=1), RECEIVER)
        terminal, probes = cold[:, -PROBES - 1:-PROBES], cold[:, -PROBES:]
        blocks = {p: kernel(model, original, p) for p in policies()}
        _inspect(structure, blocks)
        own_logits, own_cache = blocks[RECEIVER]
        if (not np.isfinite(own_logits).all()
                or np.max(np.abs(terminal - own_logits[:, -1:])) > MISMATCH_ATOL):
            raise ArithmeticError("Future input changed an earlier logit")
        split, _ = kernel(model, forced, RECEIVER, own_cache)
        _compare(control, probes, split)
        for row in rows:
            donor = row["donor"]
            logits, cache = (kernel(model, replacement, donor) if row["changed_vectors"]
                             else blocks[donor])
            _compare(row["terminal"], terminal, logits[:, -1:])
            # Never feed the donor's terminal prediction back into this suffix.
            reused, _ = kernel(model, forced, RECEIVER, cache)
            for j in range(PROBES):
                _compare(row["probes"][j], probes[:, j:j+1], reused[:, j:j+1])
            _compare(row["later"], probes[:, 1:], reused[:, 1:])
    if (not n or structure["within_class"]["n"] != 10 * n
            or structure["across_class_same_slots"]["n"] != 14 * n
            or structure["different_slots_pairs"] != 31 * n):
        raise ArithmeticError("Incomplete policy coverage")
    if (structure["within_class"]["mismatches"] or control["mismatches"]
            or control["top1_changes"] or
            any(x["mismatches"] or x["top1_changes"] for x in rows[0]["probes"])):
        raise ArithmeticError("Matched-prefix control failed")
    a, b = (row["probes"][0]["mismatches"] for row in rows[:2])
    primary = {"n": n, "matched_mismatches": a, "changed_mismatches": b,
               "count_difference": b - a, "rate_difference": (b - a) / n}
    return {"n_requests": n, "structural": structure, "self_control": control,
            "primary": primary, "conditions": rows}


def run(seed: int, *, method: str = "sequence") -> dict:
    """Evaluate the single assigned fixture. No default seed or seed search."""
    if type(seed) is not int or not 0 <= seed < 2**32:
        raise ValueError("A registered uint32 seed is required")
    if type(method) is not str or method not in ("sequence", "token"):
        raise ValueError("Unknown computation method")
    grouping = classes()
    kernel = by_sequence if method == "sequence" else by_token
    with np.errstate(over="raise", invalid="raise", divide="raise"):
        result = _evaluate(_fixtures(seed), kernel)
    requests = GROUP_SIZE * len(SLOTS)
    if result["n_requests"] != MODELS * requests:
        raise ArithmeticError("Incomplete fixture")
    return {"study": "prefix-identity-v1", "seed": seed, "models": MODELS,
            "requests_per_model": requests, "slot_counts": list(SLOTS), "receiver": RECEIVER,
            "mismatch_atol": MISMATCH_ATOL, "replication_atol": REPLICATION_ATOL,
            "classes": grouping, **result}


def assert_agreement(first: dict, second: dict) -> None:
    """Compare both implementations without rounding any measured maxima."""
    def visit(a, b, path):
        if type(a) is not type(b):
            raise ArithmeticError("Type mismatch at " + path)
        if isinstance(a, dict):
            if a.keys() != b.keys():
                raise ArithmeticError("Key mismatch at " + path)
            for key in a:
                visit(a[key], b[key], path + "." + key)
        elif isinstance(a, list):
            if len(a) != len(b):
                raise ArithmeticError("Length mismatch at " + path)
            for i, (v, w) in enumerate(zip(a, b)):
                visit(v, w, f"{path}[{i}]")
        elif type(a) is float and path.endswith(".max_abs_error"):
            if not (math.isfinite(a) and math.isfinite(b) and abs(a - b) <= REPLICATION_ATOL):
                raise ArithmeticError("Maximum error mismatch at " + path)
        elif a != b or (type(a) is float and not math.isfinite(a)):
            raise ArithmeticError("Mismatch at " + path)

    visit(first, second, "result")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", required=True, type=int, help="The journal's uint32 seed")
    parser.add_argument("--method", required=True, choices=("sequence", "token"))
    args = parser.parse_args()
    print(json.dumps(run(args.seed, method=args.method), indent=2, allow_nan=False))
