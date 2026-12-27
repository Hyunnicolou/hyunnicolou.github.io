"""Check arithmetic in published result tables on a local checkout, without a network.

    python3 -B public/examples/check_results.py

Only the Python standard library is required. This reads the JSON already in
the repository. It does not verify the origin of measurements or rerun training.
"""
from fractions import Fraction
import json
import math
from pathlib import Path
from statistics import mean


ROOT = Path(__file__).resolve().parents[1] / "experiments"


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def close(a, b):
    need(math.isclose(a, b, rel_tol=0, abs_tol=5.01e-9), f"Mismatch: {a} and {b}")


def lookup(v, name):
    x, = (row for row in v["conditions"] if row["condition"] == name)
    return x


def delay(v):
    rows = {(r["delay_samples"], r["gain"]): r for r in v["conditions"]}
    n = v["n_clips"]
    need(len(rows) == len(v["conditions"]) == 20 and n == 8000, "Delay grid")
    for r in rows.values():
        need(0 <= r["worse"] <= n-r["ties"] <= n, "Energy counts")
    for g in (1, .5):
        close(rows[0, g]["median_energy_ratio"], (1-g)**2)
        need(rows[0, g]["worse"] == 0, "No delay")
    worse = rows[v["hz"]//100, 1]["worse"]
    return f"10 ms at unit gain increased residual energy on {worse}/{n} clips ({worse/n:.2%})."


def recovery(v):
    ratios = {}
    for r in v["conditions"]:
        denominator = r["untreated_energy"]
        close(r["fixed_ratio"], r["fixed_energy"]/denominator)
        close(r["fitted_ratio"], r["fitted_energy"]/denominator)
        saving = (r["fixed_energy"]-r["fitted_energy"]) / denominator
        close(r["normalized_saving"], saving)
        need(sum(r["fitted_vs_fixed"].values()) == r["trials"], "Triplet accounting")
        ratios[r["condition"]] = saving
    close(v["primary"]["normalized_saving"], ratios["constant"])
    return (f"Fixed minus fitted energy / untreated energy. "
            f"Stable {ratios['constant']:+.4f}, after a jump {ratios['jump']:+.4f}.")


def refresh(v):
    p = v["primary"]
    tab = v["discordant_replay"]["paired"]
    need(all(p[k] == value for k, value in tab.items()), "Policy replay")
    need(min(tab.values()) >= 0 and sum(tab.values()) == p["trials"], "Paired cells")
    need(tab["both"]+tab["candidate_only"] == p["paired_successes"], "Candidate count")
    need(tab["both"]+tab["unconditional_only"] == p["unconditional_successes"], "Control count")
    delta = tab["candidate_only"]-tab["unconditional_only"]
    close(p["paired_gain"], delta/p["trials"])
    return f"Conditional minus always update. {delta:+d}/{p['trials']} ({100*delta/p['trials']:+.2f} pp)."


def prefix(v):
    a, b = [lookup(v, k+"_same_vectors")["probes"][0] for k in ("same_class", "other_class")]
    p = v["primary"]
    need(a["n"] == b["n"] == p["n"] == v["n_requests"], "Prefix requests")
    gap = b["mismatches"]-a["mismatches"]
    need(p["count_difference"] == gap and a["mismatches"] == p["matched_mismatches"]
         and b["mismatches"] == p["changed_mismatches"], "Prefix mismatches")
    close(p["rate_difference"], gap/p["n"])
    return (f"Class swap with vectors fixed. {b['mismatches']}/{b['n']} numerical mismatches, "
            f"{b['top1_changes']} top choices changed.")


def overlap(v):
    for key in ("selected", "fixed"):
        r = v[key]
        a = r["scores"]["ordered"]
        for k in ("n", "early", "late", "early_only", "late_only", "both", "neither"):
            need(sum(x["scores"]["ordered"][k] for x in r["blocks"]) == a[k], "Confirmation blocks")
            need(sum(x["ordered"][k] for x in r["rotations"]) == a[k], "Speaker rotations")
        need(a["early"] == a["early_only"] + a["both"], "Early counts")
        need(a["late"] == a["late_only"] + a["both"], "Late counts")
        need(a["early"]+a["late_only"]+a["neither"] == a["n"], "Pair counts")
    a = v["selected"]["scores"]["ordered"]
    delta = a["early_only"]-a["late_only"]
    need(v["primary"]["difference"] == delta and v["primary"]["n"] == a["n"], "Selected condition")
    close(v["primary"]["fraction"], delta/a["n"])
    return f"Early minus late. {delta:+d}/{a['n']} ({100*delta/a['n']:+.2f} pp)."


def transfer(v, rolled):
    need(v["splits"] == rolled["splits"] and rolled["experiment"] == "duplex-lab-rolled-targets"
         and rolled["shift"] == 7, "Rolled targets")
    n = v["splits"][2]["clips"]
    groups = [[r for r in v["runs"] if r["anchor_weight"] == a] for a in (0, 1)] + [rolled["runs"]]
    need(len(v["runs"]) == 6 and all([r["seed"] for r in g] == [11, 29, 47] for g in groups),
         "Paired training seeds")
    need(all(0 <= r["max_abs_gram_error"] < 1e-10 for r in groups[2]), "Target geometry")
    details = []
    for method, fits in zip(("copy", "aligned", "rolled"), groups):
        lost = recovered = hits = 0
        for r in fits:
            need([e["epoch"] for e in r["curve"]] == list(range(1, 19)), "Missing training epoch")
            need(all(0 <= e["validation_copy_correct"] <= v["splits"][1]["clips"] for e in r["curve"]),
                 "Invalid validation count")
            best = max(r["curve"], key=lambda t: t["validation_copy_correct"])
            need(best["epoch"] == r["epoch"] and best["validation_copy_correct"] == r["validation_copy_correct"],
                 "First validation maximum")
            c, o, b = [r["clean"][k] for k in ("copy", "opposite", "both")]
            need(all(type(x) is int for x in (c, o, b)) and 0 <= b <= min(c, o) and c + o - b <= n,
                 "Impossible joint success count")
            lost += c - b
            recovered += o - b
            hits += o
        details.append(f"{method} {hits/(n*3):.1%} ({lost} lost, {recovered} recovered)")
    return "Opposite accuracy: " + ", ".join(details) + "."


def duplex(v):
    n = v["splits"][2]["clips"]
    group = [r for r in v["runs"] if r["anchor_weight"] == 1]
    need(len(group) == 3 and n == 1168, "Speech test split")
    def solved(r, setting):
        p = r["roles"][setting]["different"]
        need(0 <= p["both"] <= p["changed"] <= p["pairs"] == 392, "Role reversal")
        need(2*p["both"] <= p["correct"] <= p["both"]+p["pairs"], "Role cells")
        return p["both"]/p["pairs"]
    rates = [mean(solved(r, s) for r in group) for s in ("microphone", "exact", "gain_0.8", "late_10ms")]
    need(rates[0] == 0, "Identical input cannot distinguish orientations")
    return "Both orientations correct. None, exact, 80%, late: " + ", ".join(f"{v:.1%}" for v in rates)+"."


def room(v):
    paths = v["confirmation_paths"]
    w = str(v["choices"][-1]["block"])
    ordered = [(r, n) for r in ("meeting", "lecture", "stairway") for n in range(1, 4)]
    need([(x["room"], x["position"]) for x in paths] == ordered, "Room and position")
    p = v["primary"]
    a, b = [], []
    for x in paths:
        scores = x["scores"]
        need(scores["full"]["quiet_32"] == "3"*128, "Known filter in quiet")
        for q, label in ((a, w), (b, "16")):
            bits = scores[label]["near_32"]
            need(len(bits)==128 and set(bits)<=set("0123"), "Per-path trials")
            q.extend(c=="3" for c in bits)
    delta = [l-r for l, r in zip(a, b)]
    need(sum(a)==p["selected"] and sum(b)==p["contiguous"], "Room paired totals")
    need((delta.count(1), delta.count(-1))==(p["gains"], p["losses"]), "Room reversals")
    need(p["difference"] == sum(delta) and p["n"] == len(a) == 1152, "Room test denominator")
    need(sum(r["paired"]["difference"] for r in v["by_room"].values())==sum(delta), "Room total")
    return f"Selected minus contiguous. {sum(delta):+d}/{len(a)} matches ({100*mean(delta):+.2f} pp)."


def feedback(v):
    p = v["primary"]
    pairs = []
    for row in v["by_model"]:
        a, b = row["correct_fresh"], row["permuted_fresh"]
        need(len(a) == len(b) == 6, "Queue worlds")
        delta = [y-x for x, y in zip(a, b)]
        need(delta == row["paired_differences"], "Paired losses")
        pairs.append(delta)
    need(len(pairs) == 2 and p["denominator"] == 18432, "Model and job count")
    total = sum(map(sum, pairs))
    need(p["numerator"] == total, "Aggregate queue losses")
    close(p["reduction"], total/18432)
    return f"Shuffled minus correct. {total:+d}/18432 deadline misses ({100*total/18432:+.2f} pp)."


def panel(v):
    d = []
    for b in v["cohorts"]:
        for g in b["groups"]:
            q = g["observations"]["scores"]["short"]
            d.append(Fraction(*q[b["weight"]]["top1"]) - Fraction(*q[4]["top1"]))
    need(len(d) == 9 and mean(d) == Fraction(*v["summary"]["difference"]), "Paired title retrieval")
    return f"Proposal minus equal blend. {float(mean(d))*100:+.2f} pp."


CHECKS = {"reference-delay-v1": delay, "delay-recovery-v1": recovery,
          "refresh-policy-v1": refresh, "prefix-identity-v1": prefix, "overlap-placement-v1": overlap,
          "full-duplex-speech": duplex, "feedback-transfer-v2": feedback, "room-memory-v1": room}


def audit(root=ROOT):
    result = {}
    for file in sorted(root.glob("*/results.json")):
        key = file.parent.name
        v = json.loads(file.read_text(encoding="utf-8"))
        if key == "full-duplex-speech":
            need(v["experiment"] == "duplex-lab-v1", "Unexpected voice experiment")
        else:
            need(v["study"] == key, "Study ID mismatch")
        check = panel if key.startswith("retrieval-panel-") else CHECKS[key]
        result[key] = check(v)
        if key == "full-duplex-speech":
            rolled = json.loads((file.parent/"anchor-control.json").read_text(encoding="utf-8"))
            result[key] += " " + transfer(v, rolled)
    required = {"reference-delay-v1", "delay-recovery-v1", "refresh-policy-v1",
                "prefix-identity-v1", "overlap-placement-v1", "room-memory-v1", "full-duplex-speech",
                "feedback-transfer-v2"}
    need(required <= result.keys(), "Missing core result files")
    return result


if __name__ == "__main__":
    for name, line in audit().items():
        print(name, line)
