"""Replay a fixed set of adaptive searches on a simulated FIFO batching problem.

The proposal transcript contains only accepted numerical actions and validity flags.
No service calls, randomness from an endpoint, or actual speech requests are needed.
Use the companion queue_world.py and Python 3.12.

    python feedback_transfer.py proposals.json --method event
    python feedback_transfer.py proposals.json --method reference
"""

import argparse
from collections import Counter
from itertools import product
import json
from pathlib import Path
import random

if __package__:
    from . import queue_world as q
else:
    import queue_world as q


SEEDS = (1007291, 1013681, 1021929, 1031267, 1045971, 1060107)
ROUTES = ("deepseek-v4.1-flash", "glm-5.2")
ARMS = ("correct", "permuted")
ROUNDS = 4
PROBES = ((0, 4), (4, 2), (8, 8), (16, 12))
REFS = ("frozen", "uniform", "random", "grid")
BASE = list(q.BASELINE) * 4
N = 4 * 384


def require(condition, message):
    if not condition:
        raise ValueError(message)


def physical(seed):
    names = list(q.SCENES)
    random.Random(100000 + seed).shuffle(names)
    return names


def rotation(seed):
    order = list(range(4))
    random.Random(200000 + seed).shuffle(order)
    result = [0] * len(order)
    for i, key in enumerate(order):
        result[key] = order[(i + 1) % 4]
    return result


def schedule(seed, step):
    cells = list(product(ROUTES, ARMS))
    random.Random(400000 + 10 * seed + step).shuffle(cells)
    return cells


def check(action):
    require(
        type(action) is list
        and len(action) == 8
        and all(
            type(x) is int and x in (q.WAITS if i % 2 == 0 else q.CAPS)
            for i, x in enumerate(action)
        ),
        "Unsupported policy",
    )
    return action


def cost(seed, partition, action, method):
    check(action)
    stats = [
        q.evaluate(
            seed, partition, name, action[2 * i], action[2 * i + 1], method=method
        )
        for i, name in enumerate(physical(seed))
    ]
    require(
        all(
            x["n"] == 384
            and 0 <= x["late"] <= 384
            and x["late"] == sum(x["per_stream_late"])
            for x in stats
        ),
        "Incomplete simulation",
    )
    return [x["late"] for x in stats]


def public_feedback(seed, arm, action, method="event"):
    # Show no labels from either evaluation partition.
    require(arm in ARMS, "Unknown experimental arm")
    correct = cost(seed, "dev", action, method)
    observed = correct if arm == "correct" else [correct[i] for i in rotation(seed)]
    require(sorted(observed) == sorted(correct), "Corrupt feedback")
    return {"policy": action, "reported_late": observed}


def history_key(seed, model, arm):
    return f"world-{SEEDS.index(seed) + 1}-model-{ROUTES.index(model) + 1}-{arm}"


def validate_actions(transcript):
    require(
        type(transcript) is dict and set(transcript) == {"study", "trajectories"},
        "Unexpected transcript fields",
    )
    data = transcript["trajectories"]
    require(
        transcript["study"] == "feedback-transfer-v2"
        and type(data) is dict
        and set(data)
        == {history_key(s, m, a) for s, m, a in product(SEEDS, ROUTES, ARMS)},
        "Missing or unknown trajectory",
    )
    for v in data.values():
        require(type(v) is list and len(v) == ROUNDS, "Bad trajectory length")
        previous = BASE
        for step in v:
            require(
                type(step) is dict
                and set(step) == {"valid", "policy"}
                and type(step["valid"]) is bool,
                "Unexpected response field",
            )
            action = check(step["policy"])
            require(
                step["valid"] or action == previous,
                "Missing response changed the policy",
            )
            previous = action
    return data


def controls(seed, method):
    rng = random.Random(300000 + seed)
    randoms = [
        [rng.choice(q.WAITS if i % 2 == 0 else q.CAPS) for i in range(8)]
        for _ in range(4)
    ]
    oracle = []
    # A joint policy is separable. Exhaust all 64 choices per scene on dev.
    for scene in physical(seed):
        _, w, c = min(
            (q.evaluate(seed, "dev", scene, w, c, method=method)["late"], w, c)
            for w, c in product(sorted(q.WAITS), sorted(q.CAPS))
        )
        oracle += [w, c]
    return {
        "frozen": [BASE],
        "uniform": [BASE] + [list(x) * 4 for x in PROBES],
        "random": [BASE] + randoms,
        "grid": [oracle],
    }


def choose(seed, choices, method):
    totals = [sum(cost(seed, "dev", a, method)) for a in choices]
    winner = totals.index(min(totals))
    return {
        "policy": choices[winner],
        "choice_index": winner,
        "development_curve": totals,
        "dev": totals[winner],
    }


def select(transcript, method):
    require(method in ("event", "reference"), "Unknown queue simulator")
    data = validate_actions(transcript)
    selected = []
    coverage = Counter()
    for seed in SEEDS:
        refs = controls(seed, method)
        chosen = {k: choose(seed, v, method) for k, v in refs.items()}
        actors = []
        for model in ROUTES:
            arms = {}
            for arm in ARMS:
                steps = data[history_key(seed, model, arm)]
                coverage[f"{model}/{arm}"] += sum(x["valid"] for x in steps)
                options = [BASE] + [x["policy"] for x in steps]
                arms[arm] = choose(seed, options, method)
            actors.append({"model": model, **arms})
        selected.append({"seed": seed, "controls": chosen, "actors": actors})

    return selected, dict(coverage)


def run(transcript, method, *, committed=None):
    selected, coverage = select(transcript, method)
    if committed is not None:
        require(selected == committed, "Deployment changed after development")
    # Freeze every selection before evaluating a single new stream.
    for world in selected:
        seed = world["seed"]
        choices = list(world["controls"].values()) + [
            a[k] for a in world["actors"] for k in ARMS
        ]
        for item in choices:
            require(
                world["controls"]["grid"]["dev"]
                <= item["dev"]
                <= world["controls"]["frozen"]["dev"],
                "Development optimum or frozen bound violated",
            )
            for part in ("fresh", "stress"):
                item[part + "_by_scene"] = cost(seed, part, item["policy"], method)
                item[part] = sum(item[part + "_by_scene"])

    by_model = []
    for i, m in enumerate(ROUTES):
        actors = [w["actors"][i] for w in selected]
        diff = [x["permuted"]["fresh"] - x["correct"]["fresh"] for x in actors]
        true_fresh = [x["correct"]["fresh"] for x in actors]
        perm_fresh = [x["permuted"]["fresh"] for x in actors]
        by_model.append(
            {
                "model": m,
                "correct_fresh": true_fresh,
                "permuted_fresh": perm_fresh,
                "paired_differences": diff,
                "wins": sum(x > 0 for x in diff),
                "losses": sum(x < 0 for x in diff),
                "ties": diff.count(0),
            }
        )
    aggregate = {}
    for arm in (*REFS, *ARMS):
        aggregate[arm] = {}
        for p in ("dev", "fresh", "stress"):
            samples = (
                [w["controls"][arm][p] for w in selected]
                if arm in REFS
                else [a[arm][p] for w in selected for a in w["actors"]]
            )
            aggregate[arm][p] = sum(samples) / (N * len(samples))
    gaps = [
        sum(x["paired_differences"][i] for x in by_model) for i in range(len(SEEDS))
    ]
    denom = N * len(ROUTES) * len(SEEDS)
    effect = sum(gaps) / denom
    require(
        abs((aggregate["permuted"]["fresh"] - aggregate["correct"]["fresh"]) - effect)
        < 1e-12,
        "Paired and pooled signs differ",
    )
    return {
        "study": "feedback-transfer-v2",
        "n_per_policy": N,
        "valid_proposals": dict(coverage),
        "initial": BASE,
        "seeds": list(SEEDS),
        "rounds": ROUNDS,
        "n_calls_planned": 96,
        "primary": {
            "numerator": sum(gaps),
            "denominator": denom,
            "reduction": effect,
            "per_world": [v / (len(ROUTES) * N) for v in gaps],
        },
        "miss_rates": aggregate,
        "by_model": by_model,
        "decisions": selected,
    }


def unique(pairs):
    if len(dict(pairs)) != len(pairs):
        raise ValueError("Duplicate transcript key")
    return dict(pairs)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("transcript", type=Path)
    parser.add_argument("--method", choices=("event", "reference"), required=True)
    args = parser.parse_args()
    saved = json.loads(args.transcript.read_text(), object_pairs_hook=unique)
    print(json.dumps(run(saved, args.method), indent=2, allow_nan=False))
