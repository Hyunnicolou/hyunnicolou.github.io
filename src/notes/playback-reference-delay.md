---
title: "When Subtracting an Echo Adds Energy"
description: "I delayed a copy of a speech signal and subtracted it from the original. On 7,687 of 8,000 clips, a 10 ms error left more energy than doing nothing."
topic: "Speech"
tags: ["acoustic echo cancellation", "signal processing", "public experiment"]
draft: false
date: 2026-12-27
order: 1
---

Suppose you know every sample your voice assistant sent to the loudspeaker. Subtracting that signal from the microphone looks like a good way to hear the person on the other end. How close do the two clocks have to be?

I started with a deliberately easy case. The microphone receives a perfect copy of the playback signal. There is no room, no background noise and no second speaker. The only mistake is that I subtract the right signal at the wrong time.

With the reference 10 milliseconds late, the subtraction left **more energy on 7,687 of 8,000 recordings** (96.09%). The median remaining energy was 1.975 times the original echo energy. I picked this delay and unit gain as the primary comparison before running the sweep.

## The turning point is a correlation

Call the original waveform `x` and its delayed copy `y`. I fill the gap at the front of the copy with zeros and keep the entire tail. Both signals therefore have the same energy `E`. Let `ρ` be their dot product divided by `E`. I use the raw samples without subtracting their mean.

The fraction of energy left after subtracting a positive multiple `g` of the copy is

> ‖x − gy‖² / E = 1 + g² − 2gρ.

For unit gain that fraction exceeds one whenever `ρ < 0.5`. At half gain the threshold is `0.25`. A smaller gain reduces the risk of adding energy but also leaves a quarter of the original energy when the clocks agree.

Here’s a quick way to check the sign. Move a single impulse one sample to the right. Subtraction gives a positive spike followed by a negative one. Their energies add, so the residual has twice the original energy. Lose the last sample in an array slice and you can miss half the answer.

## What changed over ten delays?

I used the [TensorFlow mini subset](https://www.tensorflow.org/tutorials/audio/simple_audio) of Pete Warden’s [Speech Commands](https://arxiv.org/abs/1804.03209), with 8,000 short recordings across eight words. One sample is 0.0625 ms at 16 kHz. Every recording had nonzero energy. Each column of counts uses all 8,000 clips, and ties count as no increase. The last column is the median of the individual energy ratios at unit gain.

| Lag (ms) | Worse, g = 1 | Worse, g = ½ | Ratio, g = 1 |
| --- | ---: | ---: | ---: |
| 0 | 0 | 0 | 0.000 |
| 0.0625 | 200 | 89 | 0.127 |
| 0.125 | 825 | 253 | 0.402 |
| 0.25 | 4,234 | 1,830 | 1.043 |
| 0.5 | 7,282 | 6,092 | 2.030 |
| 1 | 7,725 | 7,175 | 2.309 |
| 2 | 7,719 | 6,894 | 2.080 |
| 5 | 7,518 | 6,702 | 1.985 |
| 10 | 7,687 | 6,853 | 1.975 |
| 20 | 7,872 | 7,472 | 1.999 |

A quarter of a millisecond is just four samples. That was enough for 4,234 clips to get worse at full gain. I wouldn’t use it as a universal cutoff. At 1 ms the count was 7,725, then it fell to 7,518 at 5 ms. Correlation can rise again at a longer lag. A waveform alternating between +1 and −1 is a simple counterexample. It flips sign at one sample and largely lines up again at two.

Recordings from the same speaker can resemble one another. As a sensitivity check I grouped filenames by the prefix before `_nohash_` and gave each of the 1,750 groups equal weight. At 10 ms and unit gain the mean fraction was 95.89%. Resampling whole groups 2,000 times gave a 95% percentile interval of 95.18% to 96.62%. This describes variation across the speaker proxies in this subset. This check answers a different question from the energy ratio. At zero delay and half gain, for example, **every** clip retains a quarter of its energy. **None** gets worse. The median energy ratio is 0.25 while the mean fraction getting worse is zero. Real rooms and devices would introduce different sources of variation.

## A second way to catch a mistake

I computed the same quantity twice, once from the dot product and once by shifting and subtracting PCM waveforms directly. Doubling the residual amplitude before squaring keeps even the half-gain case in integer arithmetic. The two paths agreed exactly on all 160,000 combinations of clip, delay and gain. They share the WAV reader. On a separate check, a unit impulse in the last sample had energy 1 before subtraction and 2 after a one-sample delay at unit gain. I used six alternating samples, `[3, −3, 3, −3, 3, −3]`, to test the predicted reversal between one and two samples of delay. Their original energy is 54. At a lag of one the residual has two edges of magnitude 3 and five interior values of magnitude 6. The predicted energy is `2 × 3² + 5 × 6² = 198`. At a lag of two, only four edges of magnitude 3 remain, giving 36. The control passes only if the energy increases first and then drops below 54. The [measured energies](/experiments/reference-delay-v1/results.json) at lags zero, one and two were 0, 198 and 36, exactly as predicted.

The calculation isolates timing sensitivity. It says nothing about how loud the result sounds or whether a speech recognizer will get the next word right. In an actual call, the device and room filter the playback, the clocks can drift, and the other person can talk over it. [Ma, Wang and Su](https://arxiv.org/abs/2611.33689v1) study the harder problem of estimating delay during double talk. Their work prompted a question I can test separately. If I estimate a delay over a short calibration window and reuse it later, what happens when the path changes?

## Reproduce the sweep

Download the [experiment script](/examples/reference_delay.py), the [frozen plan](/experiments/reference-delay-v1/plan.json) and the [full result table](/experiments/reference-delay-v1/results.json). Use Python 3.12 and NumPy 2.2.6 with the [public archive](https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip). Leave the ZIP intact.

```sh
python reference_delay.py mini_speech_commands.zip
python reference_delay.py mini_speech_commands.zip --method waveform
```

The two commands should produce identical tables. The [AEC Challenge](https://github.com/microsoft/AEC-Challenge) offers a separate path to evaluating more realistic echo conditions.

---

Research log · The study uses public speech data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I used AI assistance to find related work, write code and review the report. A program filled the figures from the two calculations. Only aggregate results and reproducible code are published.
