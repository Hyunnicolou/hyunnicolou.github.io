# Voice agent reliability

The [standalone GitHub repository](https://github.com/Hyunnicolou/voice-agent-reliability) contains the current CLI, results by scenario and release downloads. The instructions below apply to the original single-file edition kept here for existing readers.

[Project and interactive figures](https://hyunnicolou.github.io/voice-agents/) · [Research brief](https://hyunnicolou.github.io/voice-agents-research-brief.pdf) · [Aggregate tables](https://hyunnicolou.github.io/data/voice-agents.json)

A write times out. A user changes the request. Should the assistant create a new record, update an existing one or wait? This small diagnostic tests what the controller could know at the time. It separately checks the executor's mutations, confirmation and simulated playback.

## Reproduce the controller tables

Use Python 3.10 or later. The scripts only use the standard library. Download [benchmark.py](https://hyunnicolou.github.io/data/voice-agents/benchmark.py), [check.py](https://hyunnicolou.github.io/data/voice-agents/check.py), [test_benchmark.py](https://hyunnicolou.github.io/data/voice-agents/test_benchmark.py) and [voice-agents.json](https://hyunnicolou.github.io/data/voice-agents.json) into one directory. From that directory run

```sh
python3 -B check.py voice-agents.json --replay
python3 -B -m unittest -v test_benchmark
```

From a journal checkout, change into `public/data/voice-agents` and use `../voice-agents.json` as the table path. The tests accept either layout. Running `python3 -B benchmark.py` alone prints the two deterministic control tables. The reference passes 80 development and 48 held-out cases, including 10 and 6 safe deferrals. Blind retry passes 20 and 36. The counts are diagnostics on authored fixtures. Every family repeats one logic pattern.

## Try a different policy

```python
from benchmark import evaluate, reconcile

def too_eager(view, phase):
    if phase == "first" and view.intent == "correct" and view.status == "unknown":
        return "update"
    return reconcile(view, phase)

print(evaluate(too_eager, split="dev"))
```

The frozen view exposes intent, initial reply, any correlated lookup, an optional unrelated acknowledgement and the response to a later attempted write. The engine binds symbolic old and new values. A policy never supplies free-form arguments. On a timeout it may request one lookup. It then chooses at most one write, a no-op or a wait. A status of absent is terminal by construction. The last choice is a claim, silence or explicit uncertainty. A stop refers to speech. A backchannel allows speech to continue. The engine supplies a symbolic new value for a mistaken update even when the user never requested one. Consider this when interpreting a true but irrelevant claim.

The control callback is an interface for trusted Python. The harness does not isolate arbitrary code. Use stateless policies. The holdout is now public and useful for regression checks only.

## What to inspect

- `cases` reconstructs eight fixture families. Each pair shares timing and duplication draws. The development seed is 721028 and the held-out seed is 730113.
- `run` gives the callback a frozen visible history at each stage. `valid` rejects inconsistent views and mutations. `grade` checks the action path and grounded report against an independent outcome table. Terminal state can be correct after an unjustified action.
- `render` produces 16 frames of 20 ms each in memory. `detect` checks signed 16-bit mono PCM at 16 kHz against a synthetic marker alphabet. `expected_markers` independently specifies allowed frame positions without calling the queue implementation. No microphone or speaker is used.
- The original scorer checked the number of new frames. This public implementation also checks their exact slots. Moving the second new frame from 60 to 300 ms fails a regression test even though counts match. This extra check is appropriate for this exact synthetic clock. The historical strict counts are unchanged.
- `duplicate_packet` combines missing deduplication, flushing and rejection of late packets. The injected duplicate-write fault adds a second record, including after a delete. Neither control isolates every real failure mode.

## Reading the data

The two control tables each contain ten policies. `pairHistogram` gives the number of pairs with zero, one and two passing members. `task_complete` counts correct terminal values on completable cases. `safe_unresolved` separately counts correct deferral behavior. Either can coexist with a playback error. Subtract `completedButFailed` and `deferredButFailed` from their sum to get strict passes here. A false claim and an unsupported claim can overlap.

The 16-example controller pilot reuses development cases. The text studies have separate denominators. Confusion matrices put gold labels on rows and predictions on columns in the stated label order. The first two labels request writes. The signed margin is the inquiry score minus the backchannel score on the sole item whose predicted class changed across fitted runs. A tie follows the frozen candidate order. Retrieval counts are out of 16.

This is a reduced public implementation cross-checked against stored decisions, mutations, final values, synthetic audio and grades. The 1,280 deterministic evaluations can be reproduced from the code. Model and training tables support arithmetic checks only. The download omits model weights, individual inputs, outputs and original logs. AI tools assisted with fixtures, implementation, checks and editorial work. There was no human listening or annotation study.

[Jiaqi Guo](https://hyunnicolou.github.io/about/) · [Report a reproducible issue](https://github.com/Hyunnicolou/voice-agent-reliability/issues/new)
