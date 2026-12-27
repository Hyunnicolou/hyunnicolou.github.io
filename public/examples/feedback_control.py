"""Two policies with identical predictions under one target rule.

This is a synthetic teaching example with no external dependencies.
Run with Python 3.9+ or import run() to try a different target.
"""
from typing import NamedTuple


class Round(NamedTuple):
    threshold: int
    correct: int
    predictions: tuple


def run(target, use_feedback):
    if type(target) is not int or target not in range(0, 9):
        raise ValueError("Choose a target threshold from 0 to 8.")
    threshold = 2
    results = []
    for _ in range(3):
        xs = range(1, 9)
        predictions = tuple(x <= threshold for x in xs)
        labels = tuple(x <= target for x in xs)
        missed = sum(y and not p for y, p in zip(labels, predictions))
        extra = sum(p and not y for y, p in zip(labels, predictions))
        results.append(Round(threshold, 8 - missed - extra, predictions))
        if use_feedback:
            threshold += max(-2, min(2, missed - extra))
        else:
            threshold += 2
    return results


if __name__ == "__main__":
    for target in (6, 2):
        for adaptive in (True, False):
            rows = run(target, adaptive)
            print("Target", target, "feedback" if adaptive else "fixed", [r.correct for r in rows])
    assert run(6, True) == run(6, False)
    assert [r.correct for r in run(2, True)] == [8, 8, 8]
    assert [r.correct for r in run(2, False)] == [8, 6, 4]
