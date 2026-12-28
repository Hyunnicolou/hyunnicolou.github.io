"""Check a downloaded copy of voice-agents.json. Usage: python3 check.py voice-agents.json

This verifies the published tables. It cannot rerun the model or recover private
row-level decisions. If benchmark.py is next to this file, pass --replay to also
rebuild the deterministic control tables.
"""
import argparse
import json
from pathlib import Path


def require(ok, message):
    if not ok:
        raise ValueError(message)


def histogram(d, correct):
    bins = d["pairHistogram"]
    require(len(bins) == 3 and all(type(n) is int and n >= 0 for n in bins), "invalid bins")
    require(2 * sum(bins) == d["n"] and bins[1] + 2 * bins[2] == correct, "pair arithmetic")


def controller(d, n, unknown):
    histogram(d, d["strict_success"])
    fields = ("strict_success", "task_complete", "safe_unresolved", "completedButFailed",
              "deferredButFailed", "decision_error", "execution_error", "playback_error",
              "false_spoken_claim", "unsupported_spoken_claim", "falseAndUnsupported")
    require(all(type(d[k]) is int and 0 <= d[k] <= n for k in fields), "invalid count")
    errors = [d[k] for k in ("decision_error", "execution_error", "playback_error")]
    failed = n - d["strict_success"]
    require(max(errors) <= failed <= sum(errors), "component error counts")
    union = d["false_spoken_claim"] + d["unsupported_spoken_claim"] - d["falseAndUnsupported"]
    require(union <= failed, "claims on strict failures")
    require(d["n"] == n and d["task_complete"] <= n - unknown, "denominator")
    require(0 <= d["deferredButFailed"] <= d["safe_unresolved"] <= unknown, "unresolved count")
    require(0 <= d["completedButFailed"] <= d["task_complete"], "completion count")
    require(d["strict_success"] == d["task_complete"] - d["completedButFailed"] + d["safe_unresolved"] - d["deferredButFailed"],
            "strict count on these controls")
    require(0 <= d["falseAndUnsupported"] <= min(d["false_spoken_claim"], d["unsupported_spoken_claim"]),
            "claim overlap")


def intent(d, n):
    m = d["confusion"]
    require(d["n"] == n and len(m) == 6, "intent dimensions")
    require(all(len(x) == 6 and all(type(c) is int and c >= 0 for c in x) for x in m), "confusion entries")
    require(sum(map(sum, m)) == n, "counted intents")
    require(sum(m[i][i] for i in range(6)) == d["correct"], "accuracy")
    require(sum(sum(row[:2]) for row in m[2:]) == d["writeOnNonwrite"], "false action")
    require(m[0][1] + m[1][0] == d["wrongWrite"], "wrong operation")
    histogram(d, d["correct"])


def validate(data):
    require(data["version"] == 1 and data["labels"] ==
            ["CORRECT", "CANCEL", "STOP", "BACKCHANNEL", "INQUIRE", "CLARIFY"], "label order")
    arms = data["controls"]
    require(set(arms) == {"dev", "holdout"}, "control splits")
    for split, n, u in (("dev", 80, 10), ("holdout", 48, 6)):
        require(len(arms[split]) == 10, "control count")
        for row in arms[split].values():
            controller(row, n, u)
        require(arms[split]["fixed"]["strict_success"] == n, "reference")
    require(set(arms["dev"]) == set(arms["holdout"]), "policies")
    require(sum(rows["blind_retry"]["completedButFailed"] for rows in arms.values()) == 26,
            "blind retry counterexample")
    pilot = data["pilot"]
    for name in ("reference", "model"):
        controller(pilot[name], 16, 2)
    require(pilot["reference"]["strict_success"] == 16, "pilot reference")
    m, t, a = pilot["model"], pilot["timeoutBreakdown"], pilot["ackBreakdown"]
    require(t == {"changedRequestedRecord": 6, "unknownStatusChangedRecord": 2, "noRecordToChange": 4}
            and a == {"backchannel": 2, "correction": 2}, "pilot cohorts")
    require(sum(t.values()) + sum(a.values()) == 16 and pilot["calls"] == 34 and pilot["invalid"] == 0,
            "model development sample")
    require(t["changedRequestedRecord"] + a["correction"] == m["task_complete"] == 8, "final states")
    require(sum(t.values()) == m["unsupported_spoken_claim"] == 12, "unsupported count")
    require(t["noRecordToChange"] == m["falseAndUnsupported"] == m["false_spoken_claim"] == 4, "false count")
    require(a["correction"] == m["strict_success"] == 2 and m["pairHistogram"] == [6, 2, 0], "strict pilot")
    screens = {"dev": {"rule": (23, 11), "qwen": (8, 1), "ranker": (19, 7)},
               "holdout": {"rule": (11, 3), "qwen": (8, 1)}}
    require(set(data["semantic"]) == set(screens), "semantic splits")
    for split, models in data["semantic"].items():
        require(set(models) == set(screens[split]), "semantic policies")
        for name, r in models.items():
            intent(r, 24)
            require((r["correct"], r["pairHistogram"][2]) == screens[split][name], "text diagnostic")
    b = data["perFit"]
    require(b["seeds"] == [721028, 721029] and b["rank"] == 4 and b["alpha"] == 8, "LoRA settings")
    require(b["length"] == 192 and b["candidates"] == b["labels"] == 6, "candidate budget")
    require(b["steps"] == b["supervised_class_targets"] == b["examples"] == b["labels"] * b["examplesPerClass"] == 36, "step budget")
    require(b["examples"] * b["candidates"] * b["length"] == b["padded_tokens"] == 41472, "padding")
    require(b["unpadded_tokens"] == 25326 and b["trainable_parameters"] == 81920, "training budget")
    expected = {"base": 18, "ordinary_721028": 19, "targeted_721028": 19,
                "ordinary_721029": 19, "targeted_721029": 18}
    require(set(data["intent"]) == set(expected), "fit IDs")
    base = data["intent"]["base"]
    for key, run in data["intent"].items():
        row = run["final"]
        intent(row, 48)
        require(all(sum(x) == 8 for x in row["confusion"]), "balanced final labels")
        require(row["correct"] == expected[key] == 18 + int(row["choiceMargin"] > 0), "single flip")
        require(row["changesVsBase"] == expected[key] - 18, "delta")
        # The only permitted change moves one inquiry from backchannel to inquiry.
        target = [x.copy() for x in base["final"]["confusion"]]
        target[4][3] -= row["changesVsBase"]
        target[4][4] += row["changesVsBase"]
        require(row["confusion"] == target, "location of the changed prediction")
        require(row["topTies"] == int(row["choiceMargin"] == 0), "top tie")
        require(row["pairHistogram"][2] == 3 and row["writeOnNonwrite"] == 11 and row["wrongWrite"] == 5,
                "paired or action score changed")
        intent(run["direct"], 24)
        require(run["direct"] == base["direct"], "direct screen changed")
        require(run["direct"]["correct"] == 13 and run["retrieval"] == 16, "regression screens")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("table", type=Path)
    parser.add_argument("--replay", action="store_true")
    args = parser.parse_args()
    tables = json.loads(args.table.read_text(encoding="utf-8"))
    validate(tables)
    print("Passed: control totals, controller pilot, intent matrices, pair counts and fit budgets.")
    if args.replay:
        from benchmark import replay
        require(replay() == tables["controls"], "control replay differs")
        print("Matched all ten deterministic controls across both splits (1,280 evaluations).")
