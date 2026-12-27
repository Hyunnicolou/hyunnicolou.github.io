"""Read the six published RSI tables. Python 3.10+, standard library only.

Run python3 -B check.py rsi.json after downloading the bundle, or run
python3 -B public/data/rsi/check.py from the website repository.
This is an arithmetic audit. It does not sample data, train, or call a model.
"""
from itertools import product
import json
from math import isclose
from pathlib import Path
from statistics import mean
import sys


def require(test, detail):
    if not test:
        raise ValueError(detail)


def same(a, b):
    require(isclose(a, b, abs_tol=1e-10, rel_tol=0), f"Mismatch {a} vs {b}")


def teacher(d):
    suites = d["suites"]
    require(len({s["suite"] for s in suites}) == len(suites) == 8, "Missing suite")
    for s in suites:
        same(s["improved"] + s["equal"] + s["worse"], s["pairs"])
        same(s["pairs"], 400)
        same((s["positive_sum"] + s["negative_sum"]) / s["pairs"],
             s["means"]["updated"] - s["means"]["static"])
    wins = sum(s["improved"] for s in suites)
    losses = sum(s["worse"] for s in suites)
    same(wins, 82)
    same(losses, 82)
    for name, r in d["student_training"].items():
        same(r["all_correct"] + r["all_wrong"] + r["mixed"], r["tasks"])
        if name != "handwritten":
            same(d["teacher_checks"][name]["solved"], r["tasks"])
    def gap(k):
        return 100 * mean(s["means"]["updated"] - s["means"][k] for s in suites)
    same(round(gap("static"), 3), -0.036)
    same(round(gap("base"), 2), 0.78)
    print(f"Teacher | {wins} up, {losses} down, {gap('static'):+.3f} pp vs static")


def questions(d):
    arms = d["conditions"]
    n = d["groups"]
    same(n, 64)
    for k, r in d["paired_with_router_last"].items():
        same(r["both_right"] + r["both_wrong"] + r["wins"] + r["losses"], n)
        same(r["both_right"] + r["wins"], arms["router_last"]["correct"])
        same(r["both_right"] + r["losses"], arms[k]["correct"])
        require(r["neither_truncated"] <= n, "Bad truncation count")
    clean = d["paired_with_router_last"]["immediate"]
    same(clean["last_clean_hits"], clean["other_clean_hits"])
    same(clean["neither_truncated"], n - arms["immediate"]["truncated"])
    same(arms["router_last"]["both_routes_correct"], 24)
    print("Two questions |", *(f"{v['correct']}/{n}" for v in arms.values()),
          f"| after filtering {clean['last_clean_hits']}/{clean['neither_truncated']} apiece")


def editor(d):
    r = d["handwritten"]
    same(len(r), 6)
    same(sum(t["cue_matches"] for t in r.values()), 72)
    same(sum(t["blocks"] - t["cue_same_reads"] for t in r.values()), 17)
    same(sum(t["cue_same_reads"] for k, t in r.items() if not k.startswith("first")), 48)
    m = d["separate_model_pilot"]["exact"]
    pairs = list(zip(m["inherited"], m["initial"], strict=True))
    same(len(pairs), 12)
    same(sum(x > y for x, y in pairs), 1)
    same(sum(x < y for x, y in pairs), 1)
    same(mean(x - y for x, y in pairs), 0)
    print(f"Editor | 72 matched programs | separate pilot {100 * mean(m['inherited']):.2f}% in both arms")


def memory(d):
    b = d["alternating_final"]
    rows = d["retrieval"]
    for r in rows.values():
        same((r["real"] + r["opposite"]) / 2, r["donor"])
        same(r["total"], 208)
    same(rows["4"]["real"], b["given"])
    same(rows["4"]["opposite"], b["swapped"])
    same(rows["4"]["route_correct"], 208)
    extra = d["four_labels"]
    same(mean(extra["novel"]["cyclic"]), b["given"])
    same(round(100 * mean(extra["reflected"]["dihedral"]), 2), 87.93)
    print(f"Memory | {100*rows['0']['real']:.2f}% to {100*rows['4']['real']:.2f}% | 208 routing cases")


def policies(d):
    all_rules = {"".join(bits) for bits in product("01", repeat=4)}
    by_project = {}
    for name, rows in d["rankings"].items():
        require(len(rows) == 16 and {r[0] for r in rows} == all_rules, "Missing policy")
        scores = [r[1] for r in rows]
        require(scores == sorted(scores, reverse=True), "Wrong rank")
        require(rows[0][0] == "0111" and scores[0] > scores[1], "Unexpected best policy")
        table = {r[0]: r[1:] for r in rows}
        for code, acc, fixed, broken in rows:
            same(table["0000"][0] + fixed - broken, acc)
            for i, value in enumerate((fixed, broken), 1):
                same(value, sum(table[bit][i] for bit, on in
                     zip(["1000","0100","0010","0001"], code) if on == "1"))
        by_project[name] = table
    overall = by_project.pop("mean")
    same(len(by_project), 3)
    for code in all_rules:
        for i, x in enumerate(overall[code]):
            same(x, mean(p[code][i] for p in by_project.values()))
    same(overall["0111"][0], d["comparisons"]["fitted"])
    same(overall["0001"][0], d["comparisons"]["majority"])
    print(f"Two bits | 16 policies | best 0111 at {100 * overall['0111'][0]:.2f}%")


def edits(d):
    arms = d["by_budget"]["first"]["2"]
    for mode in d["by_budget"].values():
        for k, scores in mode.items():
            for row in scores.values():
                same(row["corrected"] - row["broken"], row["gain"])
                same(row["acc"] - d["fixed"][k]["keep"], row["gain"])
    blocks = {}
    for name, projects in d["first_two_gains"].items():
        require(set(projects) == set(d["projects"]), "Missing project")
        blocks[name] = list(map(mean, zip(*projects.values(), strict=True)))
        same(len(blocks[name]), 8)
        same(mean(blocks[name]), arms[name]["gain"])
        c = d["post_hoc_matched_edits"][name]
        same(c["gain"] - c["random"], c["excess"])
        same(c["gain"], arms[name]["gain"])
        same(c["rate"], arms[name]["broken"] + arms[name]["corrected"])
    same(sum(x < y for x, y in zip(blocks["feedback"], blocks["direct"])), 6)
    loss = d["post_hoc_two_to_four"]
    same(loss["early_gain"] + loss["late_gain"], loss["overall"])
    same(d["by_budget"]["first"]["4"]["feedback"]["acc"] - arms["feedback"]["acc"], loss["overall"])
    gain = 100 * arms["feedback"]["gain"]
    same(round(gain, 2), -7.44)
    print(f"Local edits | {100*arms['feedback']['acc']:.2f}% with feedback | {gain:+.2f} pp vs keep")


def main():
    checks = {"teacher":teacher, "two-questions":questions, "fixed-editor":editor,
              "memory":memory, "two-bits":policies, "when-to-edit":edits}
    if len(sys.argv) == 2:
        tables = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    elif len(sys.argv) == 1:
        folder = Path(__file__).resolve().parent
        tables = {k:json.loads((folder/(k+".json")).read_text(encoding="utf8")) for k in checks}
    else:
        raise SystemExit("Usage: python3 -B check.py [rsi.json]")
    require(tables.keys() == checks.keys(), "Expected all six studies")
    for name, check in checks.items():
        require(tables[name]["note"] == "rsi-" + name, "Mismatched note")
        check(tables[name])
    print("All six arithmetic checks passed.")


if __name__ == "__main__":
    main()
