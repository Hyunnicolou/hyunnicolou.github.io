"""Cross-check the published examples and datasets using the Python standard library."""
import csv
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "public" / "examples"
sys.path.insert(0, str(EXAMPLES))

import packet_replay as replay
from feedback_control import run
from duplex_timing import timeline, Tail


class ExampleTests(unittest.TestCase):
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
