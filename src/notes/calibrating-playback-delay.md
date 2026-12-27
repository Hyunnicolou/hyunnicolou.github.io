---
title: "When a 3 ms Shift Undoes Echo Calibration"
description: "I kept the distribution of playback delays fixed and changed their order. A delay estimate that helped on a stable path made the echo worse after a jump."
topic: "Speech"
tags: ["acoustic echo cancellation", "double talk", "public experiment"]
draft: false
date: 2026-12-27
order: 2
---

I gave an echo canceller 200 milliseconds to learn how long it took a voice to get from a simulated loudspeaker to a microphone. Then I waited 100 milliseconds and scored the next 300.

When the delay stayed put, the calibrated system left **0.306 units** of residual energy per unit of original echo. When the delay changed by just 3 ms between the two windows, the same system left **1.841**. A fixed delay gave 1.626 in both cases. Doing nothing gives 1.

I wanted to separate two explanations. Had I simply given the system harder delays, or had I broken its assumption that the past would predict the future?

## Swap the delays, keep the distribution

In [my first test](/notes/playback-reference-delay/) I subtracted a delayed copy of a recording and counted how often the residual energy increased. This time I added another speaker and made the system estimate the delay. [Ma, Wang and Su](https://arxiv.org/abs/2611.33689v1) study delay estimation during double talk. I used a simpler estimator so that I could examine what happens when a single estimate goes stale.

I assigned each group of recordings six initial delays of 2, 5, 8, 11, 14 and 17 ms. In the stable condition I carried the initial delay into the evaluation window. In the jump condition I swapped 2 with 5, 8 with 11, and 14 with 17. Every delay still appears once per group. Only its relationship to the earlier measurement changes.

A fixed lag sees the same six evaluation cases in a different order. Its total error must stay the same, down to the last integer. That gives me a way to catch a bug in the comparison.

## What the estimator can see

I drew one recording per selected speaker proxy from the [TensorFlow mini subset](https://www.tensorflow.org/tutorials/audio/simple_audio) of [Speech Commands](https://arxiv.org/abs/1804.03209). A group contains three different filename prefixes, one for near-end speech, one for playback and one for an unrelated reference. There are 290 groups for fitting the fixed baseline and 290 other groups for evaluation. They share no speaker proxies. Ten prefixes are unused.

The microphone is the sum of near-end speech and a delayed copy of playback at unit gain. To calibrate, I take the microphone samples from 200 to 400 ms and subtract the reference at each of 321 candidate lags, from 0 to 320 samples at 16 kHz. The lag with the least remaining energy wins.

The fixed policy minimizes the pooled calibration loss across the pilot groups. It picked 272 samples, or 17 ms, for matched playback. The per-trial policy repeats the search on each evaluation example’s earlier window. It falls back to the pilot lag if the minimum is tied or fails to improve on the original microphone. That fallback means the per-trial policy needs the pilot fit as well as its own search.

The scorer uses the clean near-end recording to measure error from 500 to 800 ms. Even the earliest playback sample needed for scoring is at 480 ms. Calibration has already ended. The clean recording is unavailable to the delay estimator.

## Every miss counts

For each policy I summed the squared residual error across all 1,740 trials, then divided by the total energy of the untreated echo. Louder echoes carry more weight. The last column counts how often the per-trial estimate was worse than leaving the signal alone.

| Path | Fixed | Per trial | Worse than raw |
| --- | ---: | ---: | ---: |
| Stable | 1.626 | 0.306 | 321 |
| ±3 ms jump | 1.626 | 1.841 | 1,590 |
| Stepped drift | 1.671 | 0.513 | 396 |
| Unrelated | 1.864 | 1.873 | 1,700 |

The primary comparison was the stable path. The difference between fixed and per-trial error, divided by untreated echo energy, was 1.31986. This can exceed one because the fixed policy itself adds energy. Resampling whole groups 2,000 times gave a descriptive 95% percentile interval from 1.11065 to 1.47220. The interval holds the pilot fit fixed and keeps each group’s six trials together.

Pooled energy can hide how often an individual example got worse. Here are the paired counts for per-trial calibration compared with the fixed lag. Lower error favors per-trial calibration.

| Path | Lower | Tied | Higher |
| --- | ---: | ---: | ---: |
| Stable | 1,301 | 223 | 216 |
| ±3 ms jump | 682 | 223 | 835 |
| Stepped drift | 1,299 | 223 | 218 |
| Unrelated | 344 | 1,094 | 302 |

On the matched stable path, 1,343 of 1,740 trials accepted the exact initial lag. The policy fell back 2 times. Both tracks had nonzero energy in 1,728 evaluation windows. That does not establish continuous overlapping speech. All 6 windows with zero original echo energy remain in the totals.

For the stepped path I moved the delay by zero, one, two and three samples toward its paired neighbor over four consecutive 75 ms blocks. For the unrelated reference I kept the echo stable and used the third recording both to fit and to subtract. I refit its fixed baseline on the pilot groups. Even this unrelated signal produced 646 unique improvements during calibration. The other 1,094 trials fell back to 281 samples.

## What would change my mind?

The jump breaks the link between past and future. It leaves the fixed policy’s error unchanged but makes the calibrated policy worse in aggregate. I would next give a detector a second short window and count both missed jumps and unnecessary resets on stable paths. I’d charge both policies for any extra time they take before releasing audio.

This is an offline digital mixture with one delayed copy and no room response. The data overlap the earlier study. The two notes answer different questions on the same public corpus. Neither measures speech recognition, perceived quality or device latency.

## Reproduce the comparison

Use the [standalone Python program](/examples/delay_recovery.py) with NumPy 2.2.6 and the [original archive](https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip).

```sh
python delay_recovery.py mini_speech_commands.zip
python delay_recovery.py mini_speech_commands.zip --method direct
```

I computed the lag losses by correlation and then repeated the complete experiment by direct waveform subtraction. The aggregate reports matched. In every one of the 6,960 scored cases, subtracting a separately reconstructed echo with the known path recovered the original near-end waveform exactly.

The [original plan with a clarification](/experiments/delay-recovery-v1/plan.json) and [all aggregate measurements](/experiments/delay-recovery-v1/results.json) are public. One sentence in the original plan said the microphone alone supplied the objective. The calculation uses both the microphone and the candidate playback reference. Only the scorer sees the clean near-end speech. This wording correction leaves the calculation unchanged.

---

Research log · Pete Warden’s Speech Commands data are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). AI assistants helped develop the protocol, implementation and text. I retained the initial pilot, repeated the calculation and used model-assisted review. The two calculation paths share the same sampling and scoring rules.
