"""Synthetic FIFO batching engine. Python 3.10+, standard library only.

evaluate(seed, part, scene, wait, cap, method="event") evaluates a single
setting on four independent streams of 96 requests each. Choose "reference"
for a separate integer-clock implementation. Both return aggregate counts.

An experiment owner must fix root seeds, dev budgets and comparator rules
before evaluation. Freeze one eight-integer assignment in A, B, C, D order
before evaluating fresh or stress. This module provides a simulator only.
It neither selects a candidate nor enforces an external experiment's lock.
"""

from collections import deque
from functools import lru_cache
import random
from typing import NamedTuple


SCENES = ("A", "B", "C", "D")
PARTS = ("dev", "fresh", "stress")
WAITS = (0, 1, 2, 4, 6, 8, 12, 16)
CAPS = (1, 2, 3, 4, 5, 6, 8, 12)
BASELINE = (4, 4)
_REPLICATES = 4
_JOBS = 96
_OVERHEAD = (2, 11, 5, 7)


class _Stream(NamedTuple):
    arrival: tuple[int, ...]
    work: tuple[int, ...]
    budget: tuple[int, ...]


class _Counts(NamedTuple):
    late: int
    n: int
    batches: int
    on_deadline: int
    latency_sum: int


def _key(root, scene_index, part_index, replica, channel):
    # Each field occupies separate bits. All five values have fixed domains.
    return ((root << 7) | (scene_index << 5) | (part_index << 3)
            | (replica << 1) | channel)


def _generate(seed, part, scene, replica):
    """Create immutable exogenous inputs. No policy parameters enter generation."""
    key = (seed, SCENES.index(scene), PARTS.index(part), replica)
    timing = random.Random(_key(*key, 0))
    demand = random.Random(_key(*key, 1))
    stress = part == "stress"
    times, sizes, budgets = [], [], []

    def add(arrival, work, budget):
        times.append(arrival)
        sizes.append(work)
        budgets.append(budget)

    t = 0
    if scene == "A":
        for i in range(_JOBS):
            add(t, demand.choice((1, 1, 2, 2, 3)), demand.randint(5, 9))
            if stress:
                if i % 2:
                    t += timing.randint(10, 16)
            else:
                t += timing.randint(6, 12) if timing.randrange(20) < 13 else timing.randint(0, 2)
    elif scene == "B":
        while len(times) < _JOBS:
            count = demand.randint(5, 9)
            gap = timing.randint(11, 15) if stress else 0
            for j in range(min(count, _JOBS - len(times))):
                if j and not stress:
                    t += timing.randint(0, 2)
                add(t + (gap if j >= count // 2 else 0),
                    demand.randint(1, 2), demand.randint(24, 34))
            t += timing.randint(40, 54) if stress else timing.randint(33, 50)
    elif scene == "C":
        for i in range(_JOBS):
            work = demand.choice((1, 1, 1, 1, 2, 2, 9))
            budget = demand.randint(22, 29) if work == 9 else demand.randint(13, 19)
            add(t, work, budget)
            if stress:
                t += timing.randint(1, 2) if i % 12 < 6 else timing.randint(10, 15)
            else:
                t += timing.randint(2, 12)
    elif scene == "D":
        short = True
        while len(times) < _JOBS:
            count = demand.randint(7, 10) if short else demand.randint(3, 5)
            start = t
            for j in range(min(count, _JOBS - len(times))):
                if j:
                    t += timing.randint(1, 3) if short else timing.randint(4, 8)
                budget = demand.randint(15, 22) if short else demand.randint(28, 38)
                add(start if stress else t, 1 if short else 5, budget)
            t += timing.randint(14, 19)
            short = not short
    else:
        raise ValueError("Unknown scene")
    return _Stream(tuple(times), tuple(sizes), tuple(budgets))


@lru_cache(maxsize=48)
def _streams(seed, part, scene):
    return tuple(_generate(seed, part, scene, i) for i in range(_REPLICATES))


def _event(stream, overhead, wait, cap, trace=None):
    """Advance to a release event, the oldest request's timer, or batch finish."""
    arrival, work, budget = stream
    n = len(arrival)
    first = admitted = now = 0
    late = batches = on_time_edge = latency = 0
    while first < n:
        if admitted == first and arrival[first] > now:
            now = arrival[first]
        while admitted < n and arrival[admitted] <= now:
            admitted += 1
        timer = arrival[first] + wait
        if admitted - first < cap and now < timer:
            # The simulator advances its clock. The policy has no early exit
            # for the last request and never sees a future work size or budget.
            now = timer if admitted == n else min(timer, arrival[admitted])
            continue
        # Freeze membership in FIFO order before accessing any work size.
        stop = min(admitted, first + cap)
        finish = now + overhead + (stop - first) * max(work[first:stop])
        if trace is not None:
            trace.append((now, finish, first, stop))
        for i in range(first, stop):
            elapsed = finish - arrival[i]
            late += int(elapsed > budget[i])
            on_time_edge += int(elapsed == budget[i])
            latency += elapsed
        batches += 1
        first, now = stop, finish
    return _Counts(late, first, batches, on_time_edge, latency)


def _reference(stream, overhead, wait, cap, trace=None):
    """Advance one tick at a time. Process completions, arrivals and then launches."""
    waiting = deque()
    active = []
    left = tick = seen = done = 0
    misses = launches = ties = total = 0
    n = len(stream.arrival)
    while done < n:
        if active and left == 0:
            for i in active:
                deadline = stream.arrival[i] + stream.budget[i]
                if tick > deadline:
                    misses += 1
                elif tick == deadline:
                    ties += 1
                total += tick - stream.arrival[i]
                done += 1
            active = []
        while seen < n and stream.arrival[seen] == tick:
            waiting.append(seen)
            seen += 1
        if not active and waiting:
            age = tick - stream.arrival[waiting[0]]
            if len(waiting) >= cap or age >= wait:
                while waiting and len(active) < cap:
                    active.append(waiting.popleft())
                longest = max(stream.work[i] for i in active)
                left = overhead
                for _ in active:
                    left += longest
                launches += 1
                if trace is not None:
                    trace.append((tick, tick + left, active[0], active[-1] + 1))
        if active:
            left -= 1
        tick += 1
    return _Counts(misses, done, launches, ties, total)


def evaluate(seed: int, part: str, scene: str, wait: int, cap: int, method: str = "event") -> dict:
    """Return counts for one setting. The objective is late / n, minimized.

    The seed is any unsigned 32-bit Python integer. Reuse it across policies,
    scenes and parts for paired comparisons. The scene and part select distinct
    random streams. All durations use abstract integer ticks. A request finishing
    exactly on its deadline succeeds. Every admitted request completes.
    """
    if type(seed) is not int or not 0 <= seed < 2**32:
        raise ValueError("Seed must be a uint32 integer")
    if type(part) is not str or part not in PARTS:
        raise ValueError("Unknown stream partition")
    if type(scene) is not str or scene not in SCENES:
        raise ValueError("Unknown scene")
    if type(wait) is not int or wait not in WAITS or type(cap) is not int or cap not in CAPS:
        raise ValueError("Setting outside the registered grid")
    if type(method) is not str or method not in ("event", "reference"):
        raise ValueError("Unknown simulator")
    simulate = _event if method == "event" else _reference
    overhead = _OVERHEAD[SCENES.index(scene)]
    counts = [simulate(stream, overhead, wait, cap) for stream in _streams(seed, part, scene)]
    if any(s.n != _JOBS or not (0 <= s.late <= s.n - s.on_deadline)
           or not (1 <= s.batches <= s.n) for s in counts):
        raise ArithmeticError("Incomplete stream accounting")
    return {
        "late": sum(s.late for s in counts),
        "n": sum(s.n for s in counts),
        "batches": sum(s.batches for s in counts),
        "on_deadline": sum(s.on_deadline for s in counts),
        "latency_sum": sum(s.latency_sum for s in counts),
        "per_stream_late": [s.late for s in counts],
    }
