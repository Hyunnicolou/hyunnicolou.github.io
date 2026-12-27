"""Which words can a speech server put into the next turn?

Run with Python 3.10+. This is a protocol simulation with no network or audio.
Two sessions deliberately use the same turn number. Their state must stay separate.
"""

from dataclasses import dataclass
from itertools import permutations
import json


@dataclass
class Playback:
    current: int = 1
    played: int = 0
    sent: int = 3
    frozen: int | None = None

    def event(self, kind, turn, end):
        if type(turn) is not int or turn < 1 or type(end) is not int:
            raise ValueError("Malformed receipt")
        if turn != self.current:
            return
        if kind == "rendered":
            if not 0 <= end <= self.sent:
                raise ValueError("Invalid contiguous output watermark")
            # An old snapshot of the same contiguous prefix can arrive late.
            self.played = max(self.played, end)
        elif kind == "cut":
            # The player reports the contiguous prefix already delivered to output.
            if not self.played <= end <= self.sent:
                raise ValueError("Invalid cut boundary")
            self.frozen = end
            self.current += 1
            self.played, self.sent = 0, 0
        elif kind in ("generated", "returned_marker"):
            # A generated suffix can be unheard. A marker may be returned by a flush.
            return
        else:
            raise ValueError("Unknown receipt type")


def enumerate_orders(extra_progress):
    # The old player rendered two of three units before a local cut.
    # Vary network delivery order, including progress delivered out of order.
    arrivals = (
        ("A", "generated", 1, 3),
        ("A", "returned_marker", 1, 3),
        ("A", "rendered", 1, 1),
        ("A", "cut", 1, 2),
        ("B", "rendered", 1, 3),
    )
    if extra_progress:
        arrivals = arrivals + (("A", "rendered", 1, 2),)
    counts = dict(orders=0, correct_boundaries=0, other_session_ok=0,
                  incorrect_if_last_event_wins=0, incorrect_if_last_player_position_wins=0,
                  rejects_if_progress_must_arrive_in_order=0)
    for order in permutations(arrivals):
        players = {"A": Playback(), "B": Playback()}
        players["A"].event("rendered", 1, 1)
        naive = player_position = 1
        stale = False
        for session, kind, turn, end in order:
            target = players[session]
            if kind == "rendered" and target.current == turn and end < target.played:
                stale = True
            target.event(kind, turn, end)
            if session == "A":
                naive = end
                if kind in ('rendered', 'cut'):
                    player_position = end
        a, b = players.values()
        counts["orders"] += 1
        counts["correct_boundaries"] += int(a.frozen == 2 and a.current == 2)
        counts["other_session_ok"] += int(b.played == 3 and b.current == 1)
        counts["incorrect_if_last_event_wins"] += int(naive != 2)
        counts["incorrect_if_last_player_position_wins"] += int(player_position != 2)
        counts["rejects_if_progress_must_arrive_in_order"] += int(stale)
        # Replaying the cut cannot advance the new turn a second time.
        a.event("cut", 1, 2)
        assert a.current == 2 and a.frozen == 2
    expected, naive_failures, out_of_order = (720, 432, 120) if extra_progress else (120, 90, 0)
    assert counts["correct_boundaries"] == counts["other_session_ok"] == counts["orders"] == expected
    assert counts["incorrect_if_last_event_wins"] == naive_failures
    # The stale update at one can be the last of either two or three relevant events.
    assert counts["incorrect_if_last_player_position_wins"] == expected // (3 if extra_progress else 2)
    assert counts["rejects_if_progress_must_arrive_in_order"] == out_of_order
    return counts


def run():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    counts = enumerate_orders(False)
    counts["extra_progress"] = enumerate_orders(True)
    for invalid in (-1, 0, 4, True, 2.5):
        x = Playback(played=1)
        try:
            x.event("cut", 1, invalid)
        except ValueError:
            assert x.frozen is None
        else:
            raise AssertionError("Invalid receipt accepted")
    for invalid in (-1, 4, True, 1.5):
        x = Playback(played=1)
        try:
            x.event("rendered", 1, invalid)
        except ValueError:
            assert x.played == 1
        else:
            raise AssertionError("Invalid progress accepted")
    x = Playback()
    for at in (1, 2, 1, 0, 1):
        x.event("rendered", 1, at)
    assert x.played == 2
    return counts


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
