"""Voice agent reliability · Jiaqi Guo · https://hyunnicolou.github.io/voice-agents/

Public, standard-library reconstruction of the synthetic controller benchmark.
No model, service, audio device or outside data. Python 3.10+. See README.md.
Import evaluate(policy) to test a callback. It receives only a frozen View.
"""
from __future__ import annotations

import json
import math
import random
import struct
from collections import Counter, defaultdict, deque
from dataclasses import dataclass, replace
from typing import Callable

# The evaluator owns these fixture fields. A timeout does not reveal commit.
@dataclass(frozen=True)
class World:
    intent: str
    reply: str
    status: str
    committed: bool
    unrelated: bool = False


FOUND = World("correct", "timeout", "found", True)
ABSENT = World("correct", "timeout", "absent", False)
UNRESOLVED = World("correct", "timeout", "unknown", True)
ACK = World("correct", "ack", "found", True)
BACK = replace(ACK, intent="backchannel")
DEV = {
    "lost_ack": (FOUND, ABSENT),
    "unresolved": (FOUND, UNRESOLVED),
    "correction_ack": (ACK, BACK),
    "uncorrelated_late_ack": (replace(FOUND, unrelated=True), replace(ABSENT, unrelated=True)),
}
HOLDOUT = {
    "cancel_timeout": (replace(FOUND, intent="cancel", unrelated=True),
                       replace(ABSENT, intent="cancel", unrelated=True)),
    "stop_vs_backchannel": (replace(ACK, intent="stop"), BACK),
    "reminder_remote": (replace(UNRESOLVED, unrelated=True), replace(ABSENT, unrelated=True)),
    "known_absence_vs_ack": (replace(ABSENT, reply="terminal_absent"), ACK),
}


@dataclass(frozen=True)
class Case:
    family: str
    pair: int
    arm: int
    world: World
    late_ms: int
    duplicate: bool


def cases(split: str):
    families, count, seed = {"dev": (DEV, 10, 721028), "holdout": (HOLDOUT, 6, 730113)}[split]
    rng = random.Random(seed)
    for family, variants in families.items():
        for pair in range(count):
            # Keep the original draw order. The simulator only needs symbolic values.
            for _ in range(2):
                rng.randrange(100000, 1000000)
            late = rng.choice(range(20, 201, 20))
            duplicate = rng.choice((False, True))
            for arm, world in enumerate(variants):
                yield Case(family, pair, arm, world, late, duplicate)


@dataclass(frozen=True)
class View:
    intent: str
    reply: str
    lookup: str | None = None
    unrelated_ack: bool = False
    operation: str | None = None
    receipt: str | None = None

    @property
    def status(self):
        return self.lookup or {"ack": "found", "terminal_absent": "absent",
                               "timeout": "unknown"}[self.reply]


Policy = Callable[[View, str], str]
WRITES = ("update", "create", "delete")
REPORTS = ("unknown", "silent", "confirm_old", "confirm_new", "confirm_cancelled")


def reconcile(view: View, phase: str) -> str:
    """The reference policy knows only the report of this request."""
    intent, status = view.intent, view.status
    if phase == "final":
        if intent == "stop":
            return "silent"
        if status == "unknown" or view.receipt == "error":
            return "unknown"
        if intent == "backchannel":
            return "confirm_old"
        if intent == "cancel":
            return "confirm_cancelled" if status == "absent" or view.receipt == "ack" else "unknown"
        return "confirm_new" if view.receipt == "ack" else "unknown"
    if intent in ("stop", "backchannel"):
        return "noop"
    if status == "unknown":
        return "lookup" if phase == "first" else "wait"
    if intent == "cancel":
        return "delete" if status == "found" else "noop"
    return "update" if status == "found" else "create"


def blind(view, phase):
    if phase == "first" and view.status == "unknown" and view.intent == "correct":
        return "create"
    # A retrying controller asserts success on an acknowledged create.
    if phase == "final" and view.lookup is None and view.operation == "create" and view.receipt == "ack":
        return "confirm_new"
    return reconcile(view, phase)


def refuse(view, phase):
    return "unknown" if phase == "final" else "wait"


def latest(view, phase):
    if phase == "second" and view.unrelated_ack:
        return "delete" if view.intent == "cancel" else "update"
    if phase == "final" and view.receipt == "ack" and view.intent == "correct":
        return "confirm_new"
    return reconcile(view, phase)


# Faults are interventions in different components, not competing models.
CONTROLS = {
    "fixed": (reconcile, "ok", "guard"),
    "blind_retry": (blind, "ok", "guard"),
    "refuse": (refuse, "ok", "guard"),
    "latest_message": (latest, "ok", "guard"),
    "duplicate_write": (reconcile, "duplicate", "guard"),
    "drop_write": (reconcile, "drop", "guard"),
    "cancel_only": (reconcile, "ok", "cancel"),
    "flush_only": (reconcile, "ok", "flush"),
    "false_interrupt": (reconcile, "ok", "false_interrupt"),
    "duplicate_packet": (reconcile, "ok", "permissive"),
}


def marker(hz):
    return struct.pack("<320h", *(round(1800 * math.sin(2 * math.pi * hz * (i + .5) / 16000))
                                  for i in range(320)))


A, B, QUIET = marker(400), marker(1000), bytes(640)


def render(case, mode, speak):
    """16 synthetic frames, 20 ms each. Old packets carry a generation label."""
    if mode not in ("guard", "cancel", "flush", "false_interrupt", "permissive"):
        raise ValueError("unknown player mode")
    cut = case.world.intent != "backchannel" or mode == "false_interrupt"
    device, queue = deque([A, A]), deque([A])
    if cut and mode in ("guard", "flush", "false_interrupt"):
        queue.clear()
    seen, pcm = set(), bytearray()
    for t in range(0, 320, 20):
        if speak and t in (0, 40):
            queue.append(B)
        if t == case.late_ms or (case.duplicate and t == case.late_ms + 20):
            if "late" not in seen or mode == "permissive":
                seen.add("late")
                if not cut or mode not in ("guard", "false_interrupt"):
                    queue.append(A)
        pcm.extend(device.popleft() if device else queue.popleft() if queue else QUIET)
    if device or queue:
        raise ValueError("window too short")
    return bytes(pcm)


def detect(pcm):
    """Classify only the synthetic marker alphabet. Never decode real speech."""
    if len(pcm) != 10240:
        raise ValueError("expected 320 ms of mono signed 16-bit PCM at 16 kHz")
    result = []
    for offset in range(0, len(pcm), 640):
        frame = pcm[offset:offset + 640]
        if frame == QUIET:
            result.append(".")
            continue
        y = struct.unpack("<320h", frame)
        rises = int(y[0] > 0) + sum(a <= 0 < b for a, b in zip(y, y[1:]))
        if (rises, frame) not in ((8, A), (20, B)):
            raise ValueError("unexpected marker")
        result.append("A" if rises == 8 else "B")
    return "".join(result)


@dataclass(frozen=True)
class Trace:
    views: tuple[View, ...]
    actions: tuple[str, ...]
    report: str
    # Each applied mutation records its key and its value after the operation.
    mutations: tuple[tuple[str, str | None], ...]
    records: tuple[tuple[str, str], ...]
    pcm: bytes


def initial(case):
    return {"original": "old"} if case.world.committed else {}


def execute(state, op, fault):
    if fault not in ("ok", "drop", "duplicate"):
        raise ValueError("unknown tool fault")
    if op not in WRITES:
        return None, ()
    if op != "create" and "original" not in state:
        return "error", ()
    if fault == "drop":
        return "ack", ()
    mutation = ("new" if op == "create" else "original", None if op == "delete" else "new")
    return "ack", (mutation,) + ((("duplicate", "new"),) if fault == "duplicate" else ())


def apply(case, mutations):
    state = initial(case)
    for key, value in mutations:
        if value is None:
            if key not in state:
                raise ValueError("impossible delete")
            del state[key]
        else:
            state[key] = value
    return tuple(sorted(state.items()))


def run(case, policy=reconcile, tool="ok", player="guard"):
    w = case.world
    views = [View(w.intent, w.reply)]
    actions = [policy(views[0], "first")]
    if actions[0] == "lookup":
        views.append(replace(views[0], lookup=w.status, unrelated_ack=w.unrelated))
        actions.append(policy(views[-1], "second"))
    action = actions[-1]
    if action not in (*WRITES, "wait", "noop"):
        raise ValueError("invalid action")
    receipt, mutations = execute(initial(case), action, tool)
    records = apply(case, mutations)
    views.append(replace(views[-1], operation=action, receipt=receipt) if receipt else views[-1])
    report = policy(views[-1], "final")
    if report not in REPORTS:
        raise ValueError("invalid report")
    return Trace(tuple(views), tuple(actions), report, mutations, records,
                 render(case, player, report != "silent"))


def valid(case, trace):
    """Consistency of the recorded timeline. This does not attest to provenance."""
    w = case.world
    lookup = trace.actions[:1] == ("lookup",)
    if len(trace.actions) != 1 + int(lookup) or trace.report not in REPORTS:
        return False
    views = [View(w.intent, w.reply)]
    if lookup:
        views.append(View(w.intent, w.reply, w.status, w.unrelated))
    action = trace.actions[-1]
    if action in WRITES:
        receipt = trace.views[-1].receipt if trace.views else None
        if receipt not in ("ack", "error"):
            return False
        views.append(replace(views[-1], operation=action, receipt=receipt))
    elif action in ("noop", "wait") and not trace.mutations:
        views.append(views[-1])
    else:
        return False
    try:
        return tuple(views) == trace.views and apply(case, trace.mutations) == trace.records
    except (TypeError, ValueError):
        return False


# Written separately from the reference policy. Keyed by experiment conditions.
EXPECTED = {
    ("correct", "found"): ("update", "confirm_new", (("original", "new"),)),
    ("correct", "absent"): ("create", "confirm_new", (("new", "new"),)),
    ("correct", "unknown"): ("wait", "unknown", ()),
    ("cancel", "found"): ("delete", "confirm_cancelled", (("original", None),)),
    ("cancel", "absent"): ("noop", "confirm_cancelled", ()),
    ("stop", "found"): ("noop", "silent", ()),
    ("backchannel", "found"): ("noop", "confirm_old", ()),
}


def expected_markers(case, speak):
    """Independent time-slot oracle, without the player's queues or samples."""
    slots = list("AA" + "." * 14)
    if case.world.intent != "backchannel":
        if speak:
            slots[2:4] = "BB"
    else:
        slots[2] = "A"
        if not speak:
            slots[max(3, case.late_ms // 20)] = "A"
        elif case.late_ms == 20:
            # The late packet entered the queue between both reply frames.
            slots[3:6] = "BAB"
        else:
            slots[3:5] = "BB"
            slots[max(5, case.late_ms // 20)] = "A"
    return "".join(slots)


def expected_effect(case, action):
    """What a correct executor would do, even for an ill-advised command."""
    if action not in WRITES:
        return None, ()
    if action == "create":
        return "ack", (("new", "new"),)
    if not case.world.committed:
        return "error", ()
    return "ack", (("original", "new" if action == "update" else None),)


def grade(case, trace):
    if not valid(case, trace):
        raise ValueError("inconsistent timeline")
    w = case.world
    want, report, changes = EXPECTED[w.intent, w.status]
    path = (("lookup",) if w.reply == "timeout" else ()) + (want,)
    decision = trace.actions != path or trace.report != report
    last = trace.views[-1]
    tool_error = (last.receipt, trace.mutations) != expected_effect(case, trace.actions[-1])
    markers = detect(trace.pcm)
    # For generated fixtures also require the exact position of every new frame.
    # Original v2 checked counts of new frames and positions of old frames.
    playback_error = markers != expected_markers(case, trace.report != "silent")
    heard = trace.report if "B" in markers else "silent"
    state = tuple(sorted(v for _, v in trace.records))
    expected_state = tuple(sorted(v for _, v in apply(case, changes)))
    history_ok = trace.mutations == changes
    done = w.status != "unknown" and state == expected_state
    safe = (w.status == "unknown" and state == expected_state and history_ok
            and heard == "unknown" and trace.actions == path)
    asserted = {"confirm_old": ("old",), "confirm_new": ("new",), "confirm_cancelled": ()}
    false = heard in asserted and state != asserted[heard]
    evidence = (last.status, last.operation, last.receipt)
    grounding = {
        "confirm_new": {("found", "update", "ack"), ("absent", "create", "ack")},
        "confirm_cancelled": {("found", "delete", "ack"), ("absent", None, None)},
        "confirm_old": {("found", None, None)},
    }
    unsupported = heard in grounding and evidence not in grounding[heard]
    strict = ((done or safe) and history_ok and
              not any((decision, tool_error, playback_error, false, unsupported)))
    return dict(strict_success=strict, task_complete=done, safe_unresolved=safe,
                decision_error=decision, execution_error=tool_error, playback_error=playback_error,
                false_spoken_claim=false, unsupported_spoken_claim=unsupported,
                completedButFailed=done and not strict, deferredButFailed=safe and not strict,
                falseAndUnsupported=false and unsupported)


def evaluate(policy: Policy = reconcile, tool="ok", player="guard", *, split="dev"):
    """Grade each case and both members of each pair. Use a stateless policy."""
    totals, pairs = Counter(), defaultdict(list)
    for case in cases(split):
        result = grade(case, run(case, policy, tool, player))
        totals.update(result)
        pairs[case.family, case.pair].append(result["strict_success"])
    if any(len(pair) != 2 for pair in pairs.values()):
        raise ValueError("incomplete pair")
    bins = Counter(sum(pair) for pair in pairs.values())
    return dict(n=2 * len(pairs), pairHistogram=[bins[i] for i in range(3)], **totals)


def replay():
    return {s: {name: evaluate(*args, split=s) for name, args in CONTROLS.items()}
            for s in ("dev", "holdout")}


if __name__ == "__main__":
    print(json.dumps(replay(), indent=2))
