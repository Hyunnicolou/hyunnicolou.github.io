---
title: "Which Sixteen Echo Taps Would You Keep?"
description: "The strongest coefficients kept more energy. In one stairway measurement they also made a timing test worse. I tested the trade-off across nine measured paths."
topic: "Speech"
tags: ["double talk", "echo", "room acoustics", "public experiment"]
date: 2026-12-27
draft: false
order: 7
---

In a stairway, a voice comes back in pieces. If you can keep only sixteen samples of the room’s impulse response, should you save one stretch around a strong arrival, or pick the sixteen largest coefficients wherever they occur?

On the third stairway response, the largest coefficients retained **55.2%** of the squared coefficient energy. The best contiguous segment retained **47.9%**. Asked to tell a stable echo from one shifted by 3 ms, the first rule solved 86 of 128 matched tests. The segment solved 90. I picked this example after looking at the results. The planned comparison used all nine test paths.

Across those paths, eight two-sample blocks solved **990** matched tests against **970** for the contiguous segment. That’s a difference of +1.74 percentage points. I would hesitate to choose a filter layout on that average. The direction changed across rooms.

[Protocol and choices](/experiments/room-memory-v1/plan.json) · [Results for every pair](/experiments/room-memory-v1/results.json) · [Python program](/examples/room_memory.py)

## What does a correct decision mean?

My [earlier timing test](/notes/detecting-playback-delay-jumps/) used a direct digital delay. I wanted to know what survived when playback arrived by more than one path. [Ma, Wang and Su](https://arxiv.org/abs/2611.33689v1) study delay estimation during double talk. Their work suggested a narrower question I could test with a known room response. How much of the response would a detector need to keep to recognize a timing change?

I assumed the device had already measured the path from its speaker to the microphone. A tap is one coefficient of that filter, telling me how much a particular past playback sample contributes now. I kept the first 160 ms of each response at 16 kHz, or 2,560 coefficients. I used this finite filter to construct an echo and to define the full-information control.

I then made two microphone signals. In the first, playback arrives on time. In the second, I delay the filtered playback by 48 samples. I add the **same** near voice to both. I give the detector the two possible timings and a compressed version of the filter. It predicts two echoes, subtracts each from the microphone and chooses the smaller sum of squared residuals. On an exact tie it keeps the old timing.

I count a success only when the detector gets **both** versions right. A rule that always keeps the old estimate gets every stable case right and solves zero pairs. The main decision uses the first 32 ms of a chosen excerpt. The detector knows where to begin looking. I did not ask it to locate the start of an interruption.

## Picking a filter before opening the test rooms

I used five ways to store sixteen coefficients. For a block width of four, for example, I find the four consecutive taps with the largest sum of squares. I set those positions aside, find the strongest remaining non-overlapping block and repeat until I have four blocks. Ties go to the earlier position. The best contiguous segment here always means the one with the most coefficient energy. The values stay at their original delays. Intermediate widths use this greedy rule, which can miss the best joint placement.

I first asked DeepSeek to predict a width without seeing a score. It chose two blocks of eight and predicted more successes than the contiguous rule. I then ran the full comparison in a booth and an office. Qwen saw the development counts and recommended eight blocks of two. DeepSeek received those counts and the recommendation, chose the same width and forecast an improvement. I saved that choice before computing the results in the other three rooms.

A simpler selection procedure would have made the same choice. Width 2 won on development data with 350 of 384 pairs. I have one sequence of decisions here. I can’t give the model credit for beating a grid search.

| Blocks × width | Dev. pairs | Stable | Shift | Both |
| --- | ---: | ---: | ---: | ---: |
| 1 × 16 | 343 | 1,037 | 1,079 | 970 |
| 2 × 8 | 339 | 1,049 | 1,075 | 977 |
| 4 × 4 | 333 | 1,064 | 1,083 | 997 |
| 8 × 2 | 350 | 1,056 | 1,082 | 990 |
| 16 × 1 | 346 | 1,054 | 1,091 | 995 |
| Full | 374 | 1,135 | 1,125 | 1,108 |

The development column counts joint successes. The other three columns are out of 1,152 on the test paths. The initial choice solved 977 pairs there. Four blocks of four led the sixteen-tap rules at 997. Choosing that layout now would be a retrospective decision.

## The cases hidden by the mean

| Room | 8 × 2 | 1 × 16 | Gained | Lost | Net |
| --- | ---: | ---: | ---: | ---: | ---: |
| Meeting | 346 | 350 | 6 | 10 | -4 |
| Lecture | 317 | 304 | 38 | 25 | +13 |
| Stairway | 327 | 316 | 21 | 10 | +11 |

Each row covers 384 matched tests. The selected layout rescued 65 pairs and lost 45. Both layouts succeeded on 925 and failed on 117. Across the nine paths, **34** of the 128 speech pairs had more successes with the selected layout, **26** had fewer and **68** tied.

The same 128 speech pairs recur in every path. A single room contributes three paths. Treating all 1,152 comparisons as independent would hide both sources of dependence. I’d want more rooms before drawing a conclusion about buildings I haven’t measured.

## Why preserving energy can miss a change

Let `a` and `b` be the two echo predictions from the compressed filter and `y` the microphone vector. The detector switches to the delayed prediction when the following quantity is positive.

```text
D(y) = ||y − a||² − ||y − b||²
     = (2y − a − b) · (b − a)
```

Call the true echoes `e0` and `e1`. The near voice cancels when I subtract the two decision scores for the matched pair.

```text
D(y1) − D(y0) = 2(e1 − e0) · (b − a)
```

A joint success needs `D(y0) ≤ 0 < D(y1)`. If the dot product is zero or negative, **no common near voice can put the two scores on the right sides of the threshold**. The selected layout had 10 such pairs, the contiguous one had 16. A positive dot product still leaves room for both scores to fall on the same side.

Keeping the largest coefficients minimizes squared filter error among sixteen positions with unchanged values. The timing test depends on what a specific stretch of speech does to the *difference* between two echoes. The stairway example illustrates the distinction. The sign check alone doesn’t explain every error there.

## More time, or a better template?

| Layout | 8 ms | 32 ms | 64 ms | Quiet, 32 ms |
| --- | ---: | ---: | ---: | ---: |
| 1 × 16 | 708 | 970 | 1,047 | 1,104 |
| 8 × 2 | 727 | 990 | 1,073 | 1,113 |
| 16 × 1 | 727 | 995 | 1,072 | 1,113 |
| Full | 886 | 1,108 | 1,150 | 1,152 |

These are joint successes on the same 1,152 pairs. The 8 and 64 ms columns change how much of each excerpt the detector reads. In the last column I removed the near voice. Even in quiet, the selected layout missed 39 pairs. The full filter solved them all. Its reference was generated by the same operation as the true echo, a useful control for checking the implementation.

## Reproduce the measurement

I used the [Aachen Impulse Response Database v1.4](https://www.iks.rwth-aachen.de/en/research-new/tools-downloads/databases/aachen-impulse-response-database/) from RWTH Aachen University, described by Jeub, Schäfer and Vary. I took three measured responses per room. The [protocol](/experiments/room-memory-v1/plan.json) gives the filenames, the low-pass filter used before downsampling and the quantization rule. Only the path measurements and source utterances are recordings. I assembled the double talk and the timing change offline.

The words come from [TensorFlow’s mini Speech Commands subset](https://www.tensorflow.org/tutorials/audio/simple_audio), originally collected by Pete Warden and contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I used this corpus in earlier work. Within this experiment I selected a single clip per speaker ID and reserved different IDs for the 64 development and 128 test pairs. A filename prefix is a proxy for a speaker.

I lined up loud 64 ms excerpts chosen independently for each voice, keeping the playback history for filtering. I set the near voice to twice the RMS amplitude of the stable echo over those 64 ms. The delayed version uses the same scaled voice. This deliberately creates overlap. The selection and scaling can see the whole excerpt, including samples beyond the detector’s decision window.

Using Python 3.12 and NumPy 2.2.6, place the [program](/examples/room_memory.py), [plan](/experiments/room-memory-v1/plan.json), [speech archive](https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip) and the inner `AIR_wav_files.zip` from the Aachen download in one directory.

```sh
python room_memory.py mini_speech_commands.zip \
  AIR_wav_files.zip plan.json > replay.json
```

The program checks two routes for block selection and compares direct convolution with a rounded Fourier calculation. It also checks the residual and dot product decisions. These routes share the recordings, preprocessing and pairing. In the [result file](/experiments/room-memory-v1/results.json), each character in a path’s score string corresponds to one speech pair. A 1 credits the stable case, a 2 credits the shifted case and a 3 credits both. A zero means neither was correct.

I held the number of coefficients fixed. A sparse filter also needs indices and access to older samples. This experiment says nothing about whether the sparse version runs faster. A more useful next test would estimate the path in noise, remove the known decision time and let the delay move by an unknown amount.

---

I used AI assistance for the literature search, experiment design, implementation and writing. The first choices and measurements were saved locally. Two model checks of the manuscript can share biases with the models that made the choices. The program replays the saved decisions without querying a model.
