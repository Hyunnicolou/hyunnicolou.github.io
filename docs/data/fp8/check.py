"""Offline arithmetic for Geo's FP8 audio inference notes. Python 3.10+.

Save https://hyunnicolou.github.io/data/fp8.json beside this file and run
    python3 -B check.py fp8.json

Checks the published aggregates. No inference, interval estimation, network
access or individual recordings are needed. See the JSON for attribution.
"""
import json
import math
import sys
from pathlib import Path
from statistics import mean, median


def require(condition, name):
    if not condition:
        raise ValueError(name)


def one(rows, **where):
    chosen = [r for r in rows if all(r.get(k) == v for k, v in where.items())]
    require(len(chosen) == 1, "missing or duplicate cell " + str(where))
    return chosen[0]


def close(value, expected, label, tolerance=0.000001):
    require(abs(value - expected) <= tolerance, label)


def delta(pair, words):
    require(words > 0 and len(pair) == 2, "invalid denominator or pair")
    return 100 * (pair[1] - pair[0]) / words


def sweep(d):
    cells = d["h100"]["sweep"]
    require([x["clients"] for x in cells] == [1, 4, 8, 16, 32], "client counts")
    for x in cells:
        a, b = x["bf16"], x["fp8"]
        require(len(a) == len(b) == 3 and 0 < min(b) <= max(b) < min(a),
                "run counts or separation")
    a, b = mean(cells[-1]["bf16"]), mean(cells[-1]["fp8"])
    close(a, 12.24, "BF16 mean")
    close(b, 11.43, "FP8 mean", 0.005)
    return f"32 clients: {a:.2f} vs {b:.2f} req/s ({100*(b/a-1):+.1f}%)"


def load(d):
    s = d["load"]
    rows, n = s["runs"], s["requestsPerPass"]
    require(n == 64 and s["uniqueRecordings"] == 60 and len(rows) == 42, "sweep design")
    sizes = [1, 2, 4, 8, 16, 32, 64]
    rates, seconds = {}, {}
    for arm in ("B", "F"):
        for size in sizes:
            t = [one(rows, format=arm, burst=size, repeat=j) for j in (1, 2, 3)]
            for x in t:
                require(0 <= x["passCount"] <= x["stops"] == 62, "counts at load")
                require(0 <= x["peak"] <= 1 and x["passSeconds"] > 0, "load bounds")
                require(0 <= max(x["wait95"], x["post95"]) <= x["ttft95"], "clock order")
            if arm == "F":
                rates[size] = median(x["passCount"]/x["passSeconds"] for x in t)
                seconds[size] = median(x["passSeconds"] for x in t)
                if size == 64:
                    require(all(x["passCount"] == 7 for x in t), "64-request result")
    best = max(rates, key=rates.get)
    quick = min(seconds, key=seconds.get)
    require((best, quick) == (8, 64), "rate and time rankings")
    return f"FP8: {rates[best]:.3f} passes/s at {best}, shortest job {seconds[quick]:.1f} s at {quick}"


def capacity(d):
    s = d["capacity"]
    payload = math.prod(s["shape"])
    require(payload == 983040, "cache shape")
    def slots(mode):
        return int(mode[1:]) * 2**20 // (payload * (2 if mode[0] == "B" else 1))
    fixed, natural = s["fixed"], s["natural"]
    require(len(fixed) == 12 and len(natural) == 32, "capacity table size")
    for x in fixed + natural:
        require(slots(x["mode"]) == x["blocks"], "wrong block capacity")
    for x in fixed:
        require(len(x["waitByDevice"]) == len(x["ttftByDevice"]) == 3, "fixed replications")
    for mode in ("B1024", "F512", "B2048", "F1024", "B4096", "F4096"):
        for run in (["initial", "repeat"] if mode in ("B1024", "F1024") else ["repeat"]):
            arms = [one(natural, round=run, mode=mode, duration=j) for j in (60, 180, 300)]
            for a in arms:
                require(a["n"] == 18 and len(a["durations"]) == 3, "burst denominators")
                close(sum(a["durations"]), a["elapsed"], "duplicate call duration", 0.000003)
                if mode not in ("B4096", "F4096"):
                    f = one(fixed, mode=mode, duration=a["duration"])
                    require(6 * math.ceil(f["prompt"]/16) == a["inputBlocks"], "input blocks")
            total = one(natural, round=run, mode=mode, duration="all")
            for key in ("n", "words", "errors", "caps", "passCount", "elapsed"):
                close(sum(a[key] for a in arms), total[key], key + " total", 0.000003)
    arms = [one(natural, round="repeat", duration=180, mode=m)
            for m in ("B1024", "F512", "B2048", "F1024")]
    require([x["blocks"] for x in arms] == [546, 546, 1092, 1092], "matching")
    require([x["passCount"] for x in arms] == [9, 9, 18, 18], "three-minute passes")
    return "546 then 1,092 blocks (BF16 / FP8). Wait p95 in s: " + " / ".join(
        f"{x['wait95']:.3f}" for x in arms)


def mixed(d):
    r = d["mixed"]
    rows = r["bursts"]
    require(len(rows) == 39, "mixed table size")
    arms = ("B1024", "F1024", "B2048")
    totals = []
    for arm in arms:
        for tier, expected in (("L", [357, 357, 427]), ("M", [639, 639, 709]),
                               ("H", [1130, 1154, 1154])):
            t = [one(rows, tier=tier, mode=arm, burst=str(i)) for i in (1, 2, 3)]
            require(sorted(x["inputBlocks"] for x in t) == expected, "demand groups")
            require(all(x["n"] == 6 for x in t), "mixed burst size")
            subtotal = one(rows, tier=tier, mode=arm, burst="all")
            for k in ("n", "words", "errors", "passCount", "caps", "elapsed"):
                close(sum(x[k] for x in t), subtotal[k], k + " mixed tier", 0.000004)
        total = one(rows, tier="all", mode=arm, burst="all")
        for k in ("n", "words", "errors", "passCount", "caps", "elapsed"):
            close(sum(one(rows, tier=g, mode=arm, burst="all")[k] for g in "LMH"),
                  total[k], k + " mixed total", 0.000004)
        totals.append(total)
    a, b, c = totals
    v = r["passChanges"]
    require(v["gained"] == v["more"] + v["tie"] + v["fewer"], "new passes")
    require(a["passCount"] + v["gained"] - v["lost"] == b["passCount"] == c["passCount"],
            "pass changes")
    require(a["errors"] == b["errors"] == c["errors"] == 2834, "mixed edits")
    require(a["ttft50"] < b["ttft50"] and a["ttft95"] > b["ttft95"], "quantile reversal")
    m = [one(rows, mode=arm, inputBlocks=709) for arm in arms]
    require([x["postOver8"] for x in m] == [2, 0, 0], "time after first scheduling")
    return "709 blocks, p95 from first schedule to first token in s: " + " / ".join(
        f"{x['post95']:.3f}" for x in m)

def attention(d):
    r = d["attention"]
    g = r["crossover12x3"]
    v, q = g["voxtral"], g["qwen2_audio"]
    gap = v[1] - q[0]
    a, b = (v[1]-v[0])/gap, (q[1]-q[0])/gap
    close(gap, 0.018517, "crossover gap")
    close((a-b)*gap, 0.003704, "interaction")
    x, y, z = r["voxtral20x5"]
    require(y < x < z, "three-base order")
    h = r["heads5x3"]
    require(h["same"] == 15 and h["grouped"] == h["expanded"], "head replication")
    return f"Rotation shares: {a:.1%} vs {b:.1%}, symmetric average {(a+b)/2:.1%}"


def keys(d):
    p, m = d["protection"]["earlier"], d["protection"]["matched"]
    require(sum(p["wins"]) == p["n"] == 50, "first ablation size")
    full, low, _, _ = p["relativeDeviation"]
    require(m["kBytes"] == [128] + [96 + 2*32]*3, "equal key budgets")
    layers = m["layers"]
    require([x["layer"] for x in layers] == [0, 14, 29], "layer set")
    for v in layers:
        require(sum(v["wins"]) == m["nPerLayer"] == 8, "layer totals")
        require(all(v["means"][0] > x for x in v["means"][1:]), "key-only direction")
    wins = [sum(t) for t in zip(*(v["wins"] for v in layers))]
    require(wins == [8, 4, 12], "equal-budget choices")
    return f"Earlier low-band reduction {1-low/full:.1%}. Matched high / low / fixed draw wins {wins}"


def calibration(d):
    t = d["calibration"]["arms"]
    require(len(t) == 6, "calibration conditions")
    for x in t:
        require(x["textsChanged"] >= x["moreEdits"] + x["fewerEdits"], "transcript counts")
        require(x["unit"] + x["extra"] - x["avoided"] == x["calibrated"], "edit balance")
        require(x["ciPP"][0] < 0 < x["ciPP"][1], "interval coverage")
    joint = one(t, split="clean", component="kv")
    require(joint["avoided"] == joint["extra"] == 42, "offsetting edits")
    ties = joint["textsChanged"]-joint["moreEdits"]-joint["fewerEdits"]
    return f"Clean K+V: {joint['unit']} edits in both arms, {ties} changed texts tied on edit count"


def scoring(d):
    t = d["scoring"]["rows"]
    require(len(t) == 8, "scoring conditions")
    for split in ("clean", "other"):
        x, y, z, short = [one(t, split=split, rule=k)
                          for k in ("asReturned", "prefix", "quotes", "quotesUpTo30s")]
        require(x["words"] == y["words"] == z["words"] > short["words"], "word counts")
        require(x["clips"] == y["clips"] == z["clips"] > short["clips"], "sample counts")
        require(x["bf"] < x["fp"] and y["bf"] > y["fp"] and z["bf"] > z["fp"],
                "direction before and after trimming")
        if split == "clean":
            swing = (x["fp"] - y["fp"]) - (x["bf"] - y["bf"])
            require(swing == 298, "prefix effect")
    return f"Removing introductions moves the test-clean difference by {swing} edits"


def tails(d):
    t = d["tails"]
    for name in ("all", "stopped", "capped", "talks", "sensitivity"):
        x = t[name]
        require([sum(parts) for parts in zip(x["S"], x["D"], x["I"])] == x["errors"],
                "S + D + I in " + name)
    for k in ("errors", "S", "D", "I"):
        require([sum(p) for p in zip(t["capped"][k], t["stopped"][k])] == t["all"][k],
                "subset totals for " + k)
    for k in ("n", "words"):
        require(t["capped"][k] + t["stopped"][k] == t["all"][k], "subset " + k)
    limits = t["passSensitivity"]
    require(len(limits) == 16, "cutoff grid")
    for seconds in (2, 4, 8, 16):
        for ms in (20, 30, 40, 50):
            cell = one(limits, firstSeconds=seconds, spacingMs=ms)
            require(all(0 <= v <= t["stopped"]["n"] for v in cell["passes"]), "pass bounds")
    require(one(limits, firstSeconds=8, spacingMs=40)["passes"] == [33, 45], "original limits")
    require(one(limits, firstSeconds=16, spacingMs=40)["passes"] == [39, 45], "looser deadline")
    diffs = [delta(t[x]["errors"], t[x]["words"]) for x in
             ("all", "stopped", "h100All", "h100OmitLargestShift")]
    a, b = t["h100All"]["errors"], t["h100OmitLargestShift"]["errors"]
    require((a[1]-a[0]) - (b[1]-b[0]) == 424, "omitted recording contribution")
    return "FP8 minus BF16 (pp), clips all/stopped and H100 all/omit-one: " + " / ".join(
        f"{v:+.4f}" for v in diffs)


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 -B check.py fp8.json")
    data = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    require(data["version"] == 1, "unknown version")
    for i, fn in enumerate((sweep, load, capacity, mixed, attention, keys, calibration,
                            scoring, tails), 1):
        print(f"{i:02}  {fn(data)}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, IndexError, KeyError, ArithmeticError) as exc:
        raise SystemExit(f"Check failed: {exc}") from None
