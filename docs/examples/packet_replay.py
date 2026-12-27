"""A deterministic late-packet experiment, with synthetic 16-bit PCM.

Run with Python 3.9+ and no packages: python3 -B packet_replay.py
Use --json to reproduce the chart data. Nothing is recorded or played.
All times start at cancellation, not at the onset of the interruption.
"""

import argparse
import json
import math
import struct
from collections import deque

SAMPLE_RATE = 16_000
FRAME_MS = 20
SAMPLES = SAMPLE_RATE * FRAME_MS // 1_000
WINDOW_MS = 240
POLICIES = ("cancel", "clear", "guard")
ARRIVALS_MS = range(20, 201, FRAME_MS)


def marker(frequency):
    """A block of a single diagnostic tone at a low digital amplitude."""
    samples = (round(1800 * math.sin(2 * math.pi * frequency * (j + 0.5) / SAMPLE_RATE))
               for j in range(SAMPLES))
    return struct.pack(f"<{SAMPLES}h", *samples)


A = marker(400)    # interrupted answer
B = marker(1000)   # new answer
QUIET = bytes(2 * SAMPLES)


def render(policy, late_ms):
    """Device has A for 40 ms. A1 is waiting in software. A2 is in transit."""
    if policy not in POLICIES or type(late_ms) is not int or late_ms not in ARRIVALS_MS:
        raise ValueError("Choose cancel, clear or guard and a listed arrival time.")
    device = deque([A, A])
    waiting = deque([A])  # A1
    if policy in ("clear", "guard"):
        waiting.clear()
    out = bytearray()
    for t in range(0, WINDOW_MS, FRAME_MS):
        # Packets arrive before each playout tick. Ties put the new packet first.
        incoming = []
        if t in (0, 40):
            incoming.append(("new", B))
        if t == late_ms:
            incoming.append(("old", A))  # A2
        for turn, samples in incoming:
            if policy == "guard" and turn != "new":
                continue
            waiting.append(samples)
        if device:
            out.extend(device.popleft())
        elif waiting:
            out.extend(waiting.popleft())
        else:
            out.extend(QUIET)
    if device or waiting:
        raise RuntimeError("Increase the observation window before interpreting the result.")
    return bytes(out)


def classify(block):
    """Count positive half-cycles. Only valid for these aligned, noiseless blocks."""
    samples = struct.unpack(f"<{SAMPLES}h", block)
    if not any(samples):
        return "."
    cycles = int(samples[0] > 0) + sum(a <= 0 < b for a, b in zip(samples, samples[1:]))
    if cycles not in (8, 20):
        raise ValueError("Unrecognized marker")
    return {8: "A", 20: "B"}[cycles]


def measure(pcm):
    """Read the output buffer alone. No access to arrival or turn labels."""
    size = SAMPLES * 2
    if len(pcm) != 2 * SAMPLE_RATE * WINDOW_MS // 1000:
        raise ValueError("Expected one full observation window.")
    trace = "".join(classify(pcm[i:i + size]) for i in range(0, len(pcm), size))
    return {
        "trace": trace,
        "first_run_end_ms": (len(trace) - len(trace.lstrip("A"))) * FRAME_MS,
        "last_old_end_ms": (trace.rfind("A") + 1) * FRAME_MS,
        "old_duration_ms": trace.count("A") * FRAME_MS,
    }


def sweep():
    return [{"arrival_ms": t, "policy": p, **measure(render(p, t))}
            for t in ARRIVALS_MS for p in POLICIES]


def check(rows):
    assert len(rows) == len(POLICIES) * len(ARRIVALS_MS)
    assert len({(r["arrival_ms"], r["policy"]) for r in rows}) == len(rows)
    for r in rows:
        assert r["trace"].count("B") == 2
        assert r["old_duration_ms"] == {"cancel": 80, "clear": 60, "guard": 40}[r["policy"]]
        if r["policy"] == "guard":
            assert r["trace"] == "AABB........"
    for arrival, ends in [(20, [100, 80, 40]), (40, [120, 100, 40]),
                          (120, [140, 140, 40]), (200, [220, 220, 40])]:
        assert [r["last_old_end_ms"] for r in rows if r["arrival_ms"] == arrival] == ends


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true", help="print the full sweep as JSON")
    args = parser.parse_args()
    result = sweep()
    check(result)
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print("arrival_ms  policy  output        first_end_ms  last_end_ms  old_audio_ms")
        for row in result:
            print("{arrival_ms:>10}  {policy:6}  {trace}  {first_run_end_ms:>12}  "
                  "{last_old_end_ms:>11}  {old_duration_ms:>12}".format(**row))
