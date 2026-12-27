"""Cross-check the published examples and datasets using the Python standard library."""
import csv
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "public" / "examples"
sys.path.insert(0, str(EXAMPLES))

import check_results as audit
import reproduce
import packet_replay as replay
from feedback_control import run
from duplex_timing import timeline, Tail


class ExampleTests(unittest.TestCase):
    def test_published_arithmetic(self):
        records = audit.audit()
        self.assertEqual(set(records), {p.parent.name for p in (ROOT/"public/experiments").glob("*/results.json")})
        self.assertIn("-35/960", records["refresh-policy-v1"])
        self.assertIn("+448/6000", records["overlap-placement-v1"])
        self.assertIn("0.0%", records["full-duplex-speech"])

    def test_rolled_control_uses_same_seeds_and_checkpoints(self):
        folder = ROOT/"public/experiments/full-duplex-speech"
        data = json.loads((folder/"results.json").read_text())
        for field, value in (("seed", 99), ("epoch", 0), ("max_abs_gram_error", 1)):
            rotated = json.loads((folder/"anchor-control.json").read_text())
            rotated["runs"][0][field] = value
            with self.assertRaises(ValueError):
                audit.transfer(data, rotated)
        rotated = json.loads((folder/"anchor-control.json").read_text())
        data["runs"][0]["clean"]["both"] = 0
        with self.assertRaises(ValueError):
            audit.transfer(data, rotated)

    def test_speech_weights_each_speaker_pair_once(self):
        def block(gain, lag):
            return {k: [lag if k == "lag" else gain if k == "gain" else "x"*len(gain)] * 6
                    for k in ("clean","mixture","gain","lag","window","raw_lag")}
        blocks = [block("x","y"),block("yyy","aab")]
        rates, changes = audit.speech_counts(blocks, [1,3], range(6))
        self.assertEqual(rates["lag"], (0.5, 0.75))
        self.assertEqual(rates["gain"], (0.5, 0.5))
        self.assertEqual(changes["lag"], [(6,0,6),(0,18,18)])
        for k, bad in (("lag","?"), ("clean","a"), ("mixture","y")):
            invalid = block("x","y")
            invalid[k][0] = bad
            with self.assertRaises(ValueError):
                audit.speech_counts([invalid,blocks[1]], [1,3], range(6))

    def test_public_commitment_has_three_blind_predictions(self):
        pre = json.loads((ROOT/"public/protocols/matched-residual-v1.json").read_text())
        self.assertEqual(pre["forecasts"]["predictions"]["median_bp"],150)
        self.assertEqual(len(pre["programs_sha256"]),6)
        self.assertEqual(pre["selection_counts"]["n_blocks"],35)
        self.assertTrue((ROOT/"docs/protocols/matched-residual-v1.json").read_bytes() ==
                        (ROOT/"public/protocols/matched-residual-v1.json").read_bytes())

    def test_fresh_speech_needs_every_input(self):
        with self.assertRaises(ValueError):
            reproduce.matched(test_commands=Path("test"))
        path = ROOT/"public/experiments/matched-residual-v1/results.json"
        if path.is_file():
            for field in ("difference", "wins", "ties"):
                value = json.loads(path.read_text())
                value["scores"]["primary"][field] += 1
                with self.assertRaises(ValueError):
                    audit.matched(value)

    def test_flipped_paired_sign_cannot_pass(self):
        x = json.loads((ROOT/"public/experiments/refresh-policy-v1/results.json").read_text())
        x["primary"]["paired_gain"] *= -1
        with self.assertRaises(ValueError):
            audit.refresh(x)

    def test_double_counted_speaker_cannot_pass(self):
        x = json.loads((ROOT/"public/experiments/overlap-placement-v1/results.json").read_text())
        x["selected"]["rotations"][0]["ordered"]["both"] += 1
        with self.assertRaises(ValueError):
            audit.overlap(x)

    def test_reproduction_requires_matching_counts_and_fields(self):
        expected = {"n": 1, "x": [1], "max_abs_error": 0.0}
        reproduce.equal({**expected, "max_abs_error": 9e-11}, expected)
        for change in ({"n": True}, {"n": 1.0}, {"x": []}, {"x": [0]},
                       {"max_abs_error": 2e-10}, {"other": "unregistered"}):
            with self.assertRaises(ValueError):
                reproduce.equal({**expected, **change}, expected)
        with self.assertRaises(ValueError):
            reproduce.unique([("n", 1), ("n", 2)])

    def test_replay_source_and_export(self):
        observed = replay.sweep()
        self.assertEqual(observed, json.loads((ROOT / "src/data/packet-replay.json").read_text()))
        with (ROOT / "docs/packet-replay.csv").open(newline="") as file:
            exported = list(csv.DictReader(file))
        self.assertEqual([{k: str(v) for k, v in row.items()} for row in observed], exported)
        self.assertEqual(len(observed), 30)

    def test_replay_from_an_independent_schedule(self):
        # Rows use arrival times of 20, 40, ..., 200 ms. Construct the expected
        # timeline in frame coordinates without calling the signal classifier.
        for policy, base in (("cancel", "AAABB"), ("clear", "AABB"), ("guard", "AABB")):
            for tick in range(1, 11):
                expected = list(base.ljust(12, "."))
                if policy != "guard":
                    if tick == 1:
                        # A was already queued ahead of B2.
                        expected[len(base)-1:len(base)+1] = ["A", "B"]
                    else:
                        expected[max(tick, len(base))] = "A"
                samples = replay.render(policy, 20 * tick)
                blocks = [samples[i:i+640] for i in range(0, len(samples), 640)]
                self.assertEqual(blocks, [{"A": replay.A, "B": replay.B, ".": replay.QUIET}[x]
                                          for x in expected])
                row = replay.measure(samples)
                indexes = [i for i, c in enumerate(expected) if c == "A"]
                self.assertEqual(row["trace"], "".join(expected))
                self.assertEqual(row["old_duration_ms"], len(indexes)*20)
                self.assertEqual(row["last_old_end_ms"], (max(indexes)+1)*20)
                self.assertEqual(row["first_run_end_ms"], expected.index("B")*20)

    def test_inputs_and_quiet_signal(self):
        for lag in (10, 240, -20, 20.0):
            with self.assertRaises(ValueError):
                replay.render("guard", lag)
        with self.assertRaises(ValueError):
            replay.render("other", 20)
        with self.assertRaises(ValueError):
            replay.measure(replay.A)
        with self.assertRaises(ValueError):
            replay.classify(replay.marker(800))
        self.assertEqual(replay.measure(replay.QUIET * 12)["last_old_end_ms"], 0)
        for t in (-1, 2.1, True):
            with self.assertRaises(ValueError):
                timeline(t)
        for t in (-1, 9, True, 6.0):
            with self.assertRaises(ValueError):
                run(t, True)

    def test_examples(self):
        for decision in range(40, 321, 20):
            for queued in range(0, 501, 20):
                self.assertEqual(timeline(decision, queued), Tail(decision + queued + 40, decision + 40))
        for target in range(9):
            for policy in (True, False):
                for round_ in run(target, policy):
                    self.assertEqual(round_.correct, 8 - abs(round_.threshold - target))
        for name in ("duplex_timing.py", "feedback_control.py", "packet_replay.py"):
            self.assertEqual((ROOT / "docs/examples" / name).read_bytes(), (EXAMPLES / name).read_bytes())


if __name__ == "__main__":
    unittest.main()
