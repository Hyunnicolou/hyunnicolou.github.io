"""A timing illustration for a voice interruption, in milliseconds.

These are invented parameters. There is no microphone, model or audio device.
The two queues are disjoint. We assume continuous playback, no new arrivals
after cancellation, and immediate clearing of all software-buffered audio.
"""
from typing import NamedTuple


class Tail(NamedTuple):
    cancel_only_ms: int
    clear_queue_ms: int


def timeline(decision_ms=120, queued_ms=240, device_ms=40):
    for value in (decision_ms, queued_ms, device_ms):
        if type(value) is not int or value < 0:
            raise ValueError("Expected a nonnegative integer duration in ms.")
    return Tail(decision_ms + queued_ms + device_ms, decision_ms + device_ms)


if __name__ == "__main__":
    print("decision_ms,queued_ms,device_ms,cancel_only_ms,clear_queue_ms")
    for q in (0, 120, 240, 480):
        print(120, q, 40, *timeline(queued_ms=q), sep=",")
    assert timeline() == Tail(400, 160)
    assert timeline(queued_ms=0) == Tail(160, 160)
    for lag in range(40, 321, 20):
        for q in range(0, 501, 20):
            stop, clear = timeline(lag, q)
            assert stop - clear == q


def replay(clear_queue, check_turn):
    """Return labels for the chunks an illustrative player will emit.

    Cancellation has just arrived. Chunk A1 is waiting in the software
    queue. A2 was already in transit. B1 and B2 are the new answer.
    No signal is recorded or synthesized.
    """
    active_turn = "B"
    pending = ["A1"]
    if clear_queue:
        pending.clear()
    for incoming in ("B1", "A2", "B2"):
        if check_turn and incoming[0] != active_turn:
            continue
        pending.append(incoming)
    return pending


if __name__ == "__main__":
    assert replay(False, False) == ["A1", "B1", "A2", "B2"]
    assert replay(True, False) == ["B1", "A2", "B2"]
    assert replay(True, True) == ["B1", "B2"]
