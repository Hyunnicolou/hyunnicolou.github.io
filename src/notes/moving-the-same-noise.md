---
title: "Moving the Same Interference Across a Spoken Digit"
description: "I moved 48 milliseconds of speech from one half of a word to the other. I kept every sample of the interference. The classifier got 448 more cases right with early interference, a gap of 7.47 percentage points."
topic: "Speech"
tags: ["speech recognition", "overlap", "public experiment"]
date: 2026-12-27
draft: false
order: 6
---

Say “seven.” Now imagine another person speaking over the beginning of the word. Take the same fragment of their voice and move it toward the end. Which version is easier for a recognizer?

In my [earlier experiment](/notes/playback-reference-delay/) I measured the energy left after subtracting a delayed playback signal. Energy gave me a useful check on the subtraction. It also threw away the time at which the interference landed.

This time I used a small classifier and 600 new target recordings. For each one, I tried ten fragments of other speech, once early and once late. **The classifier got 448 more cases right with early interference, a gap of 7.47 percentage points.** The fragments and their energy were identical within each comparison.

[Protocol and choices](/experiments/overlap-placement-v1/plan.json) · [All counts](/experiments/overlap-placement-v1/results.json) · [Experiment](/examples/overlap_placement.py) · [Classifier](/examples/digit_probe.py)

## Moving a sound without changing its energy

A paper on [Manushya-7B and full-duplex spoken dialogue](https://arxiv.org/abs/2612.40799v1) raised a much broader question about what happens when people talk over one another. I took one small piece of the problem. Can the location of interfering speech affect which digit a fixed classifier recognizes?

I used English digits from the [Free Spoken Digit Dataset](https://github.com/Jakobovski/free-spoken-digit-dataset/tree/v1.0.10). For each pair of recordings I chose a short window from the other talker by sliding it across that recording and keeping the earliest position with the most energy. I scaled the fragment once and added it to a clean target in two places. I mirrored the **position**, keeping the samples in their original order.

The two windows never overlap. I kept floating-point amplitudes, including values outside the original playback range. I checked the positions with a second construction and checked the energy of the difference between each mixture and the clean waveform to a relative tolerance of one part in ten billion.

The local speech underneath the interference changes. So can the total energy of the mixture because the two signals can reinforce or cancel each other. The quantity I controlled was the energy of the added fragment relative to the **whole clean digit**.

## Three chances to find a difference

I let a model propose a duration, an energy ratio and a position, and predict which half would be harder. A program evaluated that choice on a block of recordings. The next model saw the earlier choices and paired counts. It could change one parameter. I used DeepSeek, Qwen and DeepSeek in that order. One reply in round three failed the format check. I requested a valid object before scoring that round. No valid setting was discarded. Each round had its own 300 target clips and 3,000 comparisons.

The middle column gives milliseconds, target-to-interference ratio in dB and inset code. Code 0 puts the windows at the outer edges, 2 places them by the midpoint and 1 is halfway between. Each observed difference is **early accuracy minus late accuracy** in percentage points. A positive number means late interference was harder.

| Run | Setting | Forecast | Points |
| --- | --- | --- | ---: |
| 1 | 48 / +3 / 1 | early harder | +7.93 |
| 2 | 48 / +9 / 1 | early harder | +8.63 |
| 3 | 48 / +9 / 2 | late harder | +4.33 |

The largest absolute gap came from round 2. I froze its 48 ms window and +9 dB ratio, with the two placements halfway from each edge toward the midpoint, rounded down to samples. For a 400 ms recording, for example, the two windows would run from 76 to 124 ms and from 276 to 324 ms. Since each proposal used a different block, the differences between rows cannot tell us the effect of changing one parameter. Selecting the largest gap can also exaggerate the size I should expect next.

## Does the direction hold on unused recordings?

I reserved two blocks before making any proposals. The first contains the dataset’s official test indices 0–4. The second contains indices 20–24. Each block has six target voices, ten digits, five takes per digit and ten interfering digits for every target.

| Indices | Early | Late | Points |
| --- | ---: | ---: | ---: |
| 0–4 | 70.70% | 62.67% | +8.03 |
| 20–24 | 67.00% | 60.10% | +6.90 |
| Both | 68.85% | 61.38% | +7.47 |

The combined direction matched the selected development result. The model’s original forecast for that setting disagreed with the combined direction. I care about that distinction. An agent can suggest an informative experiment and get its outcome wrong.

Among 6,000 pairs, the classifier was right in both positions 3,426 times and wrong in both 1,612 times. It was right only with early interference 705 times and only with late interference 257 times. Subtracting those last two counts gives +448.

The clean classifier got 430 of 600 targets right. Restricting attention to those targets leaves 4,300 pairs, with 624 early-only successes and 90 late-only successes, a net of +534. That net is actually larger than the overall difference. On targets the clean classifier missed, late interference picked up 86 more successes than early interference. A perturbation can push a wrong guess across a decision boundary in a lucky direction. I kept every target in the main comparison.

## Six people, many repeated comparisons

Each row below uses one target talker and the next talker in a fixed rotation as the source of interference. I trained the classifier on the other four. All ten interfering digits occur equally often with each target digit.

| Voice | Early | Late | Points |
| --- | ---: | ---: | ---: |
| 1 | 75.70% | 68.10% | +7.60 |
| 2 | 76.20% | 76.20% | +0.00 |
| 3 | 59.50% | 53.20% | +6.30 |
| 4 | 46.90% | 44.80% | +2.10 |
| 5 | 75.80% | 64.40% | +11.40 |
| 6 | 79.00% | 61.60% | +17.40 |

The gap was positive in 5 rotations, negative in 0 and zero in 1. Each row has 100 distinct targets, reused for 1,000 comparisons. Each interfering recording is also reused. The six rotations share speakers and training data. I would put very little trust in a confidence interval that treated those 6,000 pairs as independent.

There were 5,400 pairs in which the two digits differed. The classifier predicted the interfering digit 300 times in the early condition and 304 times in the late condition. These are literal label matches. The short fragment may contain very little evidence for its own label.

## Maybe the classifier cares about the clock

My main classifier sees four chronological averages of log-mel features plus the mean and standard deviation over the word. I fit a second classifier with just the two pooled statistics. I also tried a fixed comparison specified before the search, with 64 ms of interference at +3 dB and no inset.

| Probe | Early | Late | Points |
| --- | ---: | ---: | ---: |
| Chosen | 68.85% | 61.38% | +7.47 |
| Pooled | 52.12% | 49.75% | +2.37 |
| Fixed | 60.07% | 52.17% | +7.90 |
| Fixed pooled | 47.25% | 44.43% | +2.82 |

The simple fixed setting gave a larger absolute gap than the setting selected by the agents. Finding a contrast that repeats and finding the strongest contrast are two different accomplishments.

Removing the four time bins reduced the gap. The two positions still differed in the same direction. The pooled classifier can still respond to differences in local speech content. Even the frames at the edges can be affected by padding. I cannot separate those effects from the relative importance of different parts of the word here.

I checked the label accounting by removing the target and its duration. I placed a unit-energy fragment on a fixed half-second silent carrier and assigned each output all ten possible target labels. Accuracy was exactly 10% at both positions, as the construction requires.

## Reproduction

Use the [v1.0.10 source archive](https://github.com/Jakobovski/free-spoken-digit-dataset/tree/v1.0.10) from Jakobovski and contributors, distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Download the tagged ZIP without extracting it and name it `fsdd-1.0.10.zip`. Put it beside the [plan](/experiments/overlap-placement-v1/plan.json) and both Python files. This experiment scales, crops and mixes the recordings in memory. The release contains counts and code.

```sh
python overlap_placement.py fsdd-1.0.10.zip plan.json > replay.json
```

I used Python 3.12 and NumPy 2.2.6. Training used indices 25–49 of the four other talkers in each rotation, 1,000 clean recordings. Development used indices 5–9, 10–14 and 15–19. This custom split uses fewer training recordings than the dataset convention. The six training sets share examples across rotations.

At 8 kHz, I used a 25 ms Hamming window every 10 ms and a 256-point FFT. I took the natural log of 24 mel-band energies. I standardized features using each training fold and fit a linear classifier to one-hot labels, minimizing the sum of squared errors plus the sum of squared coefficients, excluding the intercept. Solving the normal equations and a separate augmented least-squares problem gave the same decisions. Both shared the features and the data split.

The experiment knows where the recording begins and ends and how loud the clean target is. A live assistant usually knows neither. I would start a streaming evaluation by recording *where* residual speech landed, alongside its total energy, and measuring errors at each position on that particular recognizer. This test says nothing directly about who should keep speaking, what a listener understands, or how a dialogue model behaves in a room.

I used AI assistance to propose and critique the settings, write code and edit this report. All scores come from the released computation. The model calls are unnecessary for replay.
