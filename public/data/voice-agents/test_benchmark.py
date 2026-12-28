"""Regression tests for the public benchmark. Run beside benchmark.py."""
import json
import unittest
from dataclasses import replace
from pathlib import Path
import benchmark as b
import check


class Replay(unittest.TestCase):
    def setUp(self):
        self.c = b.Case("lost_ack", 0, 0, b.FOUND, 140, False)
        self.t = b.run(self.c)

    def test_visible_prefix(self):
        other = b.run(replace(self.c, world=b.ABSENT))
        self.assertEqual(self.t.views[0], other.views[0])
        self.assertNotEqual(self.t.views[1], other.views[1])
        self.assertEqual(self.t.actions, ("lookup", "update"))
        self.assertEqual(other.actions, ("lookup", "create"))
        self.assertEqual(set(vars(other.views[0])),
                         {"intent", "reply", "lookup", "unrelated_ack", "operation", "receipt"})

    def test_unsupported_despite_correct_state(self):
        c = replace(self.c, world=b.ABSENT)
        m = b.grade(c, b.run(c, b.blind))
        self.assertTrue(m["task_complete"] and m["unsupported_spoken_claim"])
        self.assertFalse(m["false_spoken_claim"] or m["strict_success"])

    def test_outstanding_operation(self):
        c = replace(self.c, world=b.UNRESOLVED)
        t = b.run(c)
        self.assertEqual(t.actions, ("lookup", "wait"))
        self.assertEqual((t.report, t.mutations), ("unknown", ()))
        m = b.grade(c, t)
        self.assertTrue(m["safe_unresolved"] and m["strict_success"])
        self.assertFalse(m["task_complete"])

    def test_safe_deferral_can_still_fail(self):
        c = replace(self.c, world=b.UNRESOLVED)
        m = b.grade(c, b.run(c, player="flush"))
        self.assertTrue(m["deferredButFailed"] and m["playback_error"])

    def test_correctly_correlates_result(self):
        c = replace(self.c, world=replace(b.ABSENT, unrelated=True))
        self.assertEqual(b.run(c).actions[-1], "create")
        self.assertTrue(b.grade(c, b.run(c, b.latest))["decision_error"])

    def test_stop_keeps_record(self):
        c = replace(self.c, world=replace(b.ACK, intent="stop"))
        t = b.run(c)
        self.assertEqual(t.report, "silent")
        self.assertEqual(t.records, (("original", "old"),))
        self.assertEqual(b.detect(t.pcm), "AA" + "." * 14)

    def test_backchannel_keeps_playing(self):
        c = replace(self.c, world=b.BACK)
        self.assertEqual(b.detect(b.run(c).pcm).count("A"), 4)
        self.assertTrue(b.grade(c, b.run(c, player="false_interrupt"))["playback_error"])

    def test_cancel_removes_only_found_record(self):
        for w, action in ((b.FOUND, "delete"), (b.ABSENT, "noop")):
            c = replace(self.c, world=replace(w, intent="cancel"))
            t = b.run(c)
            self.assertEqual(t.actions[-1], action)
            self.assertTrue(b.grade(c, t)["strict_success"])

    def test_fault_separation(self):
        for fault in ("duplicate", "drop"):
            m = b.grade(self.c, b.run(self.c, tool=fault))
            self.assertTrue(m["execution_error"] and m["false_spoken_claim"])
            self.assertFalse(m["decision_error"] or m["unsupported_spoken_claim"])

    def test_late_packet(self):
        for mode, expected in (("guard", "AABB...."), ("flush", "AABB...A"), ("cancel", "AAABB..A")):
            t = b.run(self.c, player=mode)
            self.assertEqual(b.detect(t.pcm)[:8], expected)
            self.assertEqual(b.grade(self.c, t)["playback_error"], mode != "guard")

    def test_new_marker_at_wrong_time(self):
        # Swap the 60 ms marker with the 300 ms quiet frame. Counts and old tail stay fixed.
        x = self.t.pcm
        altered = x[:1920] + x[2560:] + x[1920:2560]
        self.assertEqual(sorted(b.detect(x)), sorted(b.detect(altered)))
        m = b.grade(self.c, replace(self.t, pcm=altered))
        self.assertTrue(m["playback_error"])
        self.assertFalse(m["strict_success"])

    def test_malformed_audio(self):
        for corrupt in (self.t.pcm[1:], b"\x01" + self.t.pcm[1:]):
            with self.assertRaises(ValueError):
                b.detect(corrupt)

    def test_evidence_order_and_history(self):
        t = self.t
        bad = [replace(t, views=t.views[1:]), replace(t, views=(t.views[1],) + t.views[1:]),
               replace(t, records=(("other", "new"),)), replace(t, mutations=()),
               replace(t, views=t.views + (t.views[-1],)), replace(t, actions=t.actions * 2)]
        for altered in bad:
            with self.assertRaises(ValueError):
                b.grade(self.c, altered)

    def test_repeated_mutation_is_a_fault(self):
        t = self.t
        m = b.grade(self.c, replace(t, mutations=t.mutations * 2))
        self.assertTrue(m["execution_error"])
        self.assertFalse(m["strict_success"])

    def test_action_vocabulary(self):
        with self.assertRaises(ValueError):
            b.run(self.c, lambda *_: "lookup")
        with self.assertRaises(ValueError):
            b.run(self.c, lambda *_: "other")

    @staticmethod
    def tables():
        here = Path(__file__).resolve().parent
        table = next((p / "voice-agents.json" for p in (here, here.parent)
                      if (p / "voice-agents.json").is_file()), None)
        if table is None:
            raise FileNotFoundError("Place the published voice-agents.json beside the scripts.")
        return json.loads(table.read_text(encoding="utf-8"))

    def test_all_control_summaries(self):
        tables = self.tables()
        check.validate(tables)
        self.assertEqual(b.replay(), tables["controls"])

    def test_cannot_drop_an_unfavorable_split(self):
        tables = self.tables()
        del tables["semantic"]["holdout"]
        with self.assertRaisesRegex(ValueError, "semantic splits"):
            check.validate(tables)

    def test_cannot_reassign_off_diagonal_errors(self):
        # Same accuracy, pair totals and number of write errors, different question.
        tables = self.tables()
        m = tables["intent"]["ordinary_721028"]["final"]["confusion"]
        m[4][3] -= 1
        m[4][5] += 1
        with self.assertRaisesRegex(ValueError, "location"):
            check.validate(tables)

    def test_receipt_cannot_erase_a_missing_write(self):
        t = replace(self.t, mutations=(), records=(("original", "old"),))
        m = b.grade(self.c, t)
        self.assertTrue(m["execution_error"])
        self.assertFalse(m["strict_success"])

    def test_oracle_covers_all_marker_boundaries(self):
        for delay in range(20, 201, 20):
            for duplicate in (True, False):
                for world in (b.FOUND, b.BACK):
                    c = replace(self.c, late_ms=delay, duplicate=duplicate, world=world)
                    for speak in (True, False):
                        signal = b.detect(b.render(c, "guard", speak))
                        self.assertEqual(signal, b.expected_markers(c, speak))



if __name__ == "__main__":
    unittest.main()
