"""Check the seven tables in duplex.json with Python 3.10+ and no packages.

    python3 -B check.py duplex.json

This is an arithmetic audit of published aggregates, not a model evaluation.
No network, model, recordings, random data, third-party libraries or writes.
"""

import argparse
from collections import Counter
from itertools import product
import json
from math import factorial, isclose
from pathlib import Path


def require(ok, what):
    if not ok:
        raise ValueError(what)


def check_loss(table):
    a = table["illustration"]
    n, m = a["targets"]
    x, y = a["meanLoss"]
    require((n, m) == (1, 9) and x == 1.8 and y == 0.2, "reply inputs")
    reply, per_target = (x + y) / 2, (n*x + m*y) / (n+m)
    require(isclose(reply, 1) and isclose(per_target, .36) and (n+m)/(2*n) == 5, "loss weights")
    g = table["gradient"]
    require(g["projected_lengths"] == [3, 1] and g["supervised_targets"] == 4, "slot counts")
    require(g["speech_rows_with_gradient"] == 4 and g["speech_rows_if_hidden"] == 0, "gradient counts")
    print(f"1. Training         {reply:.2f} per reply, {per_target:.2f} per target")


def check_selection(table):
    require([(s["split"], s["clips"], s["speakers"]) for s in table["splits"]] ==
            [("train", 5585, 1225), ("validation", 1247, 262), ("test", 1168, 263)], "split totals")
    require([r["seed"] for r in table["runs"]] == [11, 29, 47], "training seeds")
    gaps = []
    for r in table["runs"]:
        cases = r["fits"]
        require([c["method"] for c in cases] == ["copy", "aligned", "rolled"], "three objectives")
        for c in cases:
            scores = c["scores"]
            require(len(scores) == 18 and all(type(x) is int and 0 <= x <= 1247 for x in scores),
                    "invalid validation curve")
            best = max(scores)
            require((c["epoch"], c["validation"]) == (scores.index(best)+1, best), "first maximum")
            require(0 <= c["both"] <= min(c["opposite"], c["copy"]) and
                    c["copy"] + c["opposite"] - c["both"] <= 1168, "paired test counts")
        require(len({c["validation"] for c in cases}) == 3, "unexpected tie between objectives")
        winner = max(cases, key=lambda c: c["validation"])
        gap = winner["opposite"] - cases[0]["opposite"]
        require(winner["method"] == r["pick"] and gap == r["deltaVsCopy"], "retrospective pick")
        gaps.append(gap)
    require(gaps == [-64, -1, -5], "paired score differences")
    print("2. Selection        opposite vs. copy-only by seed", gaps)


def check_port(table):
    expected = {"correct": [0, 0, 0, 0], "physical_index": [0, 1, 0, 1],
                "count_marker_once": [0, 0, 1, 0], "attend_to_padding": [0, 1, 0, 1]}
    for name, pattern in expected.items():
        errors = table["errors"][name]
        xs = errors["prefill"] + errors["after_one_token"]
        require(all(0 <= x < 100 for x in xs) and [int(x > 1e-10) for x in xs] == pattern,
                f"unexpected logit differences for {name}")
    jump = table["errors"]["count_marker_once"]["after_one_token"][0]
    require(round(jump, 2) == 2.45, "second step")
    audit = table["separateFit"]
    agreement = audit["agreement"]
    require(agreement["batch_correct_vs_single"] == agreement["clips"] * agreement["prompts"] == 64
            and audit["labels"] == {"copy": 29, "opposite": 30, "both": 29}, "agreement and accuracy")
    require(round(2e6 * agreement["batch_max_abs_logit_delta"], 2) == 4.77, "margin bound")
    print(f"3. Inference        {jump:.3f} maximum absolute error on the forced step")


def check_latency(table):
    conv = sum(t*a*b*5 for t, a, b in [(98,48,80), (49,80,96), (25,96,112), (13,112,128)])
    encode, step, head = conv + 128*32, 3*48*(32+48), 48*8
    counts = table["denseMACs"]
    require(counts == {"repeat": 2*encode+4*step+2*head, "share_vector": encode+4*step+2*head,
                       "share_prefix": encode+3*step+2*head}, "dense MACs")
    t = table["illustration"]
    x, y, z, w = (t[k] for k in ("encode", "decode", "speech", "extraWait"))
    a = x+y+z
    require([a, a+x+y, a+y, a+w, a+y+w] == [110, 160, 120, 130, 140], "two-listener schedule")
    print(f"4. Reuse            {encode:,} MACs saved, {a} ms first start in both base schedules")


def check_synthesis(table):
    a = table["illustration"]
    d = a["frameMs"] * a["framesPerBlock"]
    require(d == 80 and d*a["samplesPerSecond"] == 1920000, "block duration")
    earliest = max(r-i*d for i, r in enumerate(a["readyMs"]))
    require(earliest == 140 and a["startMs"] == [90, 125, 140], "uninterrupted start")
    require(a["readyMs"] == [90, 220, 270] and
            [max(0, earliest-s) for s in a["startMs"]] == [50, 15, 0], "gap lengths")
    print(f"5. Synthesis        {earliest} ms earliest uninterrupted start with these arrivals")


def range_for(row):
    n, c, both, changes = (row[k] for k in ("pairs", "correct", "both", "changed"))
    require(all(type(i) is int and i >= 0 for i in (n, c, both, changes)), "invalid count")
    one = c - 2*both
    zero = n - both - one
    require(n == 392 and min(one, zero, changes-both, n-changes) >= 0, "incompatible role counts")
    # Independent derivation. Allocate the observed unchanged pairs between
    # one-success and zero-success pairs. An unchanged one-success pair makes
    # exactly one playback error. A changed zero-success pair can add 0 to 2.
    admissible = []
    for fixed_one in range(one+1):
        fixed_zero = n - changes - fixed_one
        if 0 <= fixed_zero <= zero:
            admissible.append((fixed_one, fixed_one + 2*(zero-fixed_zero)))
    lo, hi = min(x for x, _ in admissible), max(y for _, y in admissible)
    require(0 <= lo <= hi <= 2*n-c, "impossible interval")
    return dict(one=one, neither=zero, errors=2*n-c, low=lo, high=hi)


def check_roles(table):
    # User labels are 0 then 1. Labels 2 and 3 are other words. Confirm the
    # per-pair extremes used above, even for two different wrong guesses.
    possible = {}
    for u, v in product(range(4), repeat=2):
        key = ((u == 0) + (v == 1), u != v)
        possible.setdefault(key, set()).add((u == 1) + (v == 0))
    require(possible == {(0, False): {0}, (0, True): {0, 1, 2}, (1, False): {1},
                         (1, True): {0}, (2, True): {0}}, "per-pair possibilities")
    expected = {"microphone": (1250, 1102, 1102), "exact": (123, 27, 30),
                "gain_0.8": (610, 480, 504), "late_10ms": (1329, 861, 1275)}
    require([c["reference"] for c in table["conditions"]] == list(expected), "references")
    for c in table["conditions"]:
        total = Counter()
        require([r["seed"] for r in c["rows"]] == [11, 29, 47], "role seeds")
        for row in c["rows"]:
            recomputed = range_for(row)
            require(all(row[k] == v for k, v in recomputed.items()), "wrong per-seed bounds")
            total.update({k: v for k, v in row.items() if k != "seed"})
        require(dict(total) == c["totals"], "wrong sum across seeds")
        require((total["errors"], total["low"], total["high"]) == expected[c["reference"]],
                "published error range")
    print("6. Role swaps       861 to 1,275 playback matches among 1,329 errors at 10 ms")


def check_cut(table):
    frame = table["frameMs"]
    require(frame == 20 and [p["policy"] for p in table["packets"]] == ["cancel", "clear", "guard"],
            "packet settings")
    for p in table["packets"]:
        t = p["trace"]
        require(p["arrival_ms"] == 200 and len(t) == 12 and set(t) <= set("AB."), "packet trace")
        times = [len(t)-len(t.lstrip("A")), t.rfind("A")+1, t.count("A")]
        require([v*frame for v in times] == [p[k] for k in
                ("first_run_end_ms", "last_old_end_ms", "old_duration_ms")], "packet timing")
    require([p["last_old_end_ms"] for p in table["packets"]] == [220, 220, 40], "final old sample")
    for size, r in [(5, table["receipts"]), (6, table["receipts"]["extra_progress"])]:
        n = factorial(size)
        require(r["orders"] == r["correct_boundaries"] == r["other_session_ok"] == n, "cut orders")
        require(r["incorrect_if_last_event_wins"] == n*3//(size-1) and
                r["incorrect_if_last_player_position_wins"] == n//(size-3) and
                r["rejects_if_progress_must_arrive_in_order"] == (n//6 if size == 6 else 0), "receipt counts")
    x = table["illustration"]
    complete = [s for s in x["phraseEnds"] if s <= x["cut"]]
    require(len(complete) == 2 and (x["cut"] - complete[-1])*1000 == 50*x["samplesPerSecond"], "cut point")
    print("7. Interruption     last old sample at 220 / 220 / 40 ms, two complete phrases in the example")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, nargs="?", default=Path("duplex.json"))
    data = json.loads(parser.parse_args().file.read_text(encoding="utf-8"))
    require(data["edition"] == "duplex-notes-1", "unknown edition")
    for key, check in [("loss", check_loss), ("selection", check_selection), ("port", check_port),
                       ("latency", check_latency), ("synthesis", check_synthesis),
                       ("roles", check_roles), ("cut", check_cut)]:
        check(data[key])


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, ArithmeticError, IndexError) as ex:
        raise SystemExit(f"Check failed: {ex}") from None
