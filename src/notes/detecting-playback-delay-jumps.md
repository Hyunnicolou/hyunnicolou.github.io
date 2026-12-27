---
title: "Should an Echo Canceller Trust Its Next Estimate?"
description: "I replayed the same voices with and without a sudden 3 ms delay change. A paired test asks when a second estimate is worth using."
topic: "Speech"
tags: ["acoustic echo cancellation", "counterfactuals", "public experiment"]
draft: false
date: 2026-12-27
order: 3
---

A loudspeaker and microphone are a few milliseconds out of sync. I measure the gap. A moment later I get a different answer. Did the path change, or did the second measurement get confused by the person talking?

In [my previous test](/notes/calibrating-playback-delay/), an early estimate could make the echo worse after the delay changed. It’s tempting to replace the old estimate whenever new audio arrives. That gives the system another chance to undo a perfectly good decision.

I tried giving it a harder job. For exactly the same voices and starting delay, I constructed two sets of audio windows. In one the delay stayed put. In the other it jumped by 3 ms. **The system gets credit only if it starts at the right delay and finishes at the right delay in both recordings.**

The conditional rule passed 485 of 960 pairs. Always replacing the estimate passed 520. The difference was **-3.65 percentage points**.

## Make the two futures comparable

I drew 480 triples of distinct speaker IDs from the [TensorFlow mini subset](https://www.tensorflow.org/tutorials/audio/simple_audio) of [Speech Commands](https://arxiv.org/abs/1804.03209). I used filename prefixes as speaker proxies. The first voice is the person at the microphone. The second plays through a simulated loudspeaker. I kept the third for a control.

For each triple I drew a delay A from 24 through 248 samples and set B to A + 48. At 16 kHz the difference is 3 ms. I ran both directions. An A start can stay at A or jump to B. A B start can stay at B or jump to A. That gives two paired decisions per triple, with the same two final delays in each branch.

| Time (ms) | What happens |
| --- | --- |
| 200–300 | Estimate the initial delay from the microphone and playback. |
| 350 | Assume a change in the jump branch only. |
| 400–500 | Compare a new estimate with the old one. Freeze the decision. |
| 600–800 | Measure error against the clean near voice. |

The estimator never observes the transition. No samples around 350 ms enter either search. This design can’t measure detection latency.

The microphone is the sum of the near voice and a delayed copy of playback at unit gain. I kept the integer samples in a wider type to avoid clipping. Each search tries lags from 0 through 320 samples and minimizes the energy after subtracting one shifted playback copy. Only the scorer gets the clean target and the true delay. The first fit falls back to zero on a tie or if it can’t beat leaving the microphone alone. Zero is outside the range of true delays.

The first estimate was exact in 678 of 960 starts. The remaining 282 pairs were already lost for the primary score. I kept them in every denominator. A system that simply holds its first estimate necessarily fails the paired test because the two correct answers differ.

## One rule chosen before scoring

I asked a language model to pick one of 16 threshold combinations before the program opened the recordings for this study. It received public titles and abstract excerpts, the earlier calibration result, the question and the rule. It could set two integers. It couldn’t inspect clips or outcomes, run a search or change the scoring code. I saved the choice locally before evaluating it and ran no other threshold combination.

The unconditional rule takes the smallest lag attaining the new minimum. The conditional rule keeps the old lag unless the new minimum is unique, beats the untreated microphone, moves by at least **32 samples** (2 ms) and reduces loss by at least **10%** relative to the old lag on the same new window. All 16 choices impose a minimum shift of 32 samples or less. Every correct 48-sample jump from a correct start clears that test. Raising the shift threshold alone can screen out false resets without losing a single correct jump on this task. The gain threshold can still reject a real change.

Using the new window for both losses matters. If the person stops talking, even a bad estimate might leave less energy than a good one did a moment earlier. Comparing losses across those two windows could reward a change in speech level.

## Count the disagreements

| Paired outcome | Count |
| --- | ---: |
| Both rules pass | 475 |
| Only conditional passes | 10 |
| Only unconditional passes | 45 |
| Neither passes | 430 |

When the conditional rule alone wins, it has to block a wrong reset on the stable path and accept the correct jump. When unconditional replacement alone wins, the conditional rule must have rejected the correct jump. This follows because the conditional rule can only keep the old lag or use the same new minimizer.

I can identify the test that cost the conditional rule all 45 of those pairs. The first estimate was correct in each one, so the correct change was exactly 48 samples. That clears the 32-sample cutoff. The decision log records zero ambiguous minima and zero failures to beat the untreated microphone on the jump branch. Only the **10% loss reduction** test could have rejected those correct updates. This is an accounting argument about the disagreements. It doesn’t tell me how many other errors I’d introduce by removing that test.

After seeing the main result I wrote a [separate replay](/examples/trace_policy.py) to track each disagreement. It reuses the recordings and correlation function. It sorts the lag costs explicitly and compares exact fractions in a new decision loop. In the 10 cases the conditional rule rescued, the incorrect stable update was always too small to clear the shift threshold. In all 45 cases it lost, the correct jump fell short of the gain threshold. The two safeguards pulled in opposite directions.

Subtracting the two middle counts and dividing by 960 gives the difference above. I resampled 480 whole triples with replacement 2,000 times. Each draw kept both directions, both possible futures and both answers together. The 95% percentile interval for conditional minus unconditional was **-5.73 to -1.77 percentage points**. The interval lies below zero. Insisting on stronger evidence cost paired successes here.

The model predicted a **positive** difference. Its forecast missed the sign of the measured effect. The model chose a single rule. This experiment can’t rank all 16 combinations.

## What happens with smaller jumps?

I added a separate stress test before the threshold choice. Of the 310 speaker proxies outside the primary trial, I assigned 300 to 100 new triples. Two voices per triple supplied audio. I reserved the third because this check has no unrelated-reference branch. I used the same low delay and recordings across all four magnitudes and kept the original thresholds.

Each row below contains 100 upward and 100 downward changes, each paired with a stable path. The counts are successes out of 200 for each rule.

| Samples | ms | Conditional | Always replace |
| ---: | ---: | ---: | ---: |
| 1 | 0.0625 | 0 | 97 |
| 4 | 0.25 | 0 | 95 |
| 16 | 1 | 0 | 98 |
| 48 | 3 | 90 | 96 |

The minimum change is 32 samples. Every smaller jump has exactly zero conditional successes by construction. Even a flawless new fit must be rejected after a correct start. An incorrect start already fails the pair. The 48-sample row also uses the new speakers. These rows share recordings across magnitudes and come from the same corpus. I treat them as diagnostics and keep the original comparison separate.

## A better delay and a quieter residual are different outcomes

I also tested an unrelated reference. The path stays fixed but the second search gets the third voice, including the samples needed for its lagged copies. I restore the real reference for scoring. This isolates a corrupted measurement from subtracting an unrelated voice at playback time.

Every row covers 960 trials. *Exact* counts correct final delays without requiring a correct start. *Ratio* divides total squared waveform error by total untreated echo energy. *Worse* counts trials with more error energy than leaving the microphone alone. An oracle with the true delay recovered clean speech exactly on every trial.

| Path | Rule | Exact | Ratio | Worse |
| --- | --- | ---: | ---: | ---: |
| Stable | Keep | 678 | 0.517 | 230 |
| Stable | Replace | 721 | 0.469 | 158 |
| Stable | Conditional | 768 | 0.390 | 131 |
| Jump | Keep | 3 | 2.076 | 856 |
| Jump | Replace | 721 | 0.469 | 158 |
| Jump | Conditional | 615 | 0.816 | 282 |
| Unrelated | Keep | 678 | 0.517 | 230 |
| Unrelated | Replace | 1 | 1.963 | 850 |
| Unrelated | Conditional | 671 | 0.514 | 236 |

The identical results for unconditional replacement on stable and jumping paths follow from the swap. It sees the same two second windows in reverse order and ignores how it got there. The rule that keeps the initial delay never reads the corrupted second estimate. Its stable and unrelated rows must match too.

There’s another trap in calling every reset an error. On an unchanged path, a reset can repair a bad first estimate. Among 107 changes on the stable path, the conditional rule corrected 91 earlier errors and lost 1 correct estimate. On jumping paths it left the estimate untouched 307 times. An old error can even match the new lag by accident.

| Path | Changed | To correct | Lost correct | To wrong |
| --- | ---: | ---: | ---: | ---: |
| Stable | 107 | 91 | 1 | 16 |
| Jump | 653 | 612 | 0 | 41 |
| Unrelated | 19 | 0 | 7 | 19 |

“Lost correct” is a subset of “To wrong.” Each row counts decisions by the conditional rule. With an unrelated reference it changed the lag in 19 trials, compared with 958 under unconditional replacement.

## What this leaves open

[Ma, Wang and Su](https://arxiv.org/abs/2611.33689v1) study temporal stabilization of delay estimates during double talk. My narrower test has a single digital path, a known gain, one possible switch time and two short looks at a one-second recording. Some windows have little signal. I imposed no speech-activity or energy filter. Both searches ran for all three rules, even for the rule that ignores the second result. These data cannot tell me how much computation a device would save or what a listener would hear.

I reused recordings from earlier experiments with a new assignment. This is an exploratory test of one decision rule. The next useful check would be on fresh multichannel recordings with repeated changes and a test of speech intelligibility. I would freeze the same thresholds before looking at them.

## Reproduce the comparison

Place the [policy script](/examples/refresh_policy.py), [stress test](/examples/refresh_scale.py), [disagreement replay](/examples/trace_policy.py), [companion module](/examples/delay_recovery.py) and the [unchanged archive](https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip) in one directory. I used Python 3.12 with NumPy 2.2.6. The [study plan and locked choice](/experiments/refresh-policy-v1/plan.json) and [complete results](/experiments/refresh-policy-v1/results.json) include the sampling seeds, failed decisions and all controls.

```sh
params='{"min_shift_samples":32,"min_gain_bps":1000}'
python refresh_policy.py mini_speech_commands.zip --params "$params"
python refresh_policy.py mini_speech_commands.zip --params "$params" --method direct
python refresh_scale.py mini_speech_commands.zip --params "$params"
python refresh_scale.py mini_speech_commands.zip --params "$params" --method direct
python trace_policy.py mini_speech_commands.zip --params "$params"
```

The first command uses correlation and sliding sums of squares. The second subtracts candidate waveforms directly. Both procedures agreed on every output field in each test. The two implementations share data loading, policy logic and scoring. The last command is the post hoc check. The published JSON combines the main output, recorded prediction, stress test and disagreement replay.

---

Research log · Speech Commands is available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I used AI assistance for literature search, the threshold proposal, programming and review. The program filled the report from measured values. The choice was recorded in a local journal without an external registration service.
