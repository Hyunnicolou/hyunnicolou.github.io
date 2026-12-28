---
title: "Zero net gain, 77 different transcripts"
description: "Calibrating the Voxtral cache saved 42 word edits and added 42 others. I looked separately at keys, values and the result on harder speech."
author: "Jiaqi Guo"
topic: "Inference"
tags: ["FP8","audio inference","A100","Voxtral","calibration","E4M3","LibriSpeech","SDPA","WER","scales"]
draft: false
date: 2026-12-28
order: 16
dataFigure: "fp8Note"
---

The two numbers in the spreadsheet looked like a copy error. With a unit scale, Voxtral made 1,330 word edits on LibriSpeech test-clean. With a separate calibrated scale for keys and values at every layer, it made 1,330.

I went back to the paired outputs. The normalized transcripts differed on 77 recordings. Calibration reduced the edit count on 28, increased it on 33, and changed the words without changing the distance on the remaining 16.

## What the tie hides

The two sets of improvements and regressions have different sizes. Summing the decreases gives 42 edits saved. Summing the increases gives 42 edits added. That’s how 77 changed transcripts disappear from a corpus score with 52,576 reference words.

These counts are my retrospective breakdown of an existing scale comparison. For each utterance I subtracted the word-level Levenshtein distance under the unit scale from the distance under calibration. A drop of two contributes two to the savings. It doesn’t tell us which two words a listener would prefer.

<!--figure-->

On test-other the balance tipped. The calibrated cache saved 110 edits and added 78, for 32 fewer over 52,343 reference words. The point estimate improved by 0.061 percentage points. I wanted to know if I could trust that difference enough to add a calibration step.

## What actually changed in the cache

The model was [Voxtral Mini 3B](https://huggingface.co/mistralai/Voxtral-Mini-3B-2507) in English transcription mode. This was a Transformers reference implementation on A100. It stored E4M3 values as bytes and converted them back to BF16 before scaled dot-product attention. The model weights stayed in BF16.

The calibration set consisted of 256 [LibriSpeech](https://www.openslr.org/12/) dev-clean recordings from four speakers. The split excluded test speakers. A separate set of 128 development recordings shared no calibration speakers. For each of 30 layers I took separate maximum absolute key and value magnitudes during prefill and divided each by 448, the largest finite magnitude in this E4M3 format.

```text
write(x, s) = E4M3(clip(x / s, −448, 448))
read(q, s)  = BF16(float(q) × s)
```

For the unit arm, set every scale to one. For the calibrated arm, reuse the 60 fitted values. A prefill maximum tells me nothing about an even larger value that might occur during decoding. Four calibration speakers also leave a lot of acoustic variation uncovered.

## Keys and values didn’t vote together

Here are the differences in percentage points of word error rate (WER), calibrated minus unit. Negative favors calibration. For the single-component conditions the other component stayed BF16.

| Quantized | test-clean | test-other |
| --- | ---: | ---: |
| Keys | +0.029 | +0.044 |
| Values | −0.017 | +0.036 |
| Both | 0.000 | −0.061 |

On test-other, calibrating keys alone or values alone made the point estimate worse. Calibrating both in the joint condition made it better. Adding the first two rows would miss even the direction of the third. Each row has a different baseline, and greedy decoding can change the prefix all later tokens depend on.

All six archived 95% paired speaker-bootstrap intervals included zero. For the joint condition they were [−0.059, +0.051] on test-clean and [−0.145, +0.018] on test-other. The latter includes a potentially useful reduction as well as a small increase. The result is inconclusive for that choice of scales.

## What I’d leave out of a deployment recommendation

Three launches in each condition reproduced the same normalized outputs. I used the first for the counts. The repeats provide a check on stability, while the uncertainty calculation resampled 40 or 33 speakers in paired groups, 10,000 times. None of the joint-condition outputs hit the 256-token limit.

The [FlashInfer timing study](/notes/fp8-capacity/) used unit scales. It didn’t run the calibrated comparison above. I have no timing result to set against the cost of calibration on that serving path.

There’s an even cheaper way to change WER. In [another model’s evaluation](/notes/fp8-scoring/), a change to the scorer moved the estimate by much more than any of the six scale changes here.
