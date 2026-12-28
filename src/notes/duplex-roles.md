---
title: "How often did the model repeat the loudspeaker?"
description: "Two people swap words and leave the same recording behind. I use the saved counts to bound how many errors match the other speaker, even without individual predictions."
topic: "Speech"
tags: ["full-duplex speech","duplex series","overlap","role swap","speaker attribution","echo cancellation","reference delay","identifiability"]
date: 2026-12-28
draft: false
order: 6
dataFigure: "duplexNote"
---

In one of my speech tests, the microphone heard “up” and “down” together. Suppose the user said “down” and the assistant said “up.” A recognizer that answered “up” would be wrong in a particularly interesting way. The word was there. It came from the loudspeaker.

I went back to my [published results](/experiments/full-duplex-speech/results.json) to count those errors. I had saved how often the recognizer was right, how often it got a pair right twice and how often its answer changed. I hadn’t saved every wrong word in that table.

I can still put a lower bound on the number I wanted. With a playback reference delayed by 10 ms, **at least 861 of 1,329 wrong answers matched the loudspeaker’s word**. The same counts allow as many as 1,275. The key is to keep the two answers for each pair together.

## One recording, two jobs

The [listening example](/notes/full-duplex-speech/#mixture) uses two clips from the eight-word [Speech Commands](https://arxiv.org/abs/1804.03209) subset. Average their waveforms and call that the microphone signal. In the first trial, the user is A and the loudspeaker is B. In the second, the user is B and the loudspeaker is A. I kept the microphone samples identical.

The recognizer gets twice the mixture minus a playback reference. An exact reference cancels one source. In the delayed condition I put 160 zero samples at the front of the reference at 16 kHz and cut the same number off the end. The classifier sees the whole second. This is an error in alignment between signals, with no added wait for the classifier.

I kept the 392 pairs with different words. The other 56 pairs make the question meaningless because the speaker labels coincide. I used three trained encoders, each with the aligned objective and the copy instruction. That gives 1,176 pair evaluations and 2,352 individual answers. The same audio appears under all three seeds.

## Recovering three counts

For the delayed reference there were 1,023 correct individual answers. Twelve pairs got both directions right. Those twelve account for 24 correct answers. That leaves **999 pairs with exactly one correct answer** and 165 pairs with neither.

Here is the useful part. In a pair with one correct answer, consider the two possible patterns.

| User words | Predictions | What happened on the error? |
| --- | --- | --- |
| down, up | down, down | The wrong word was playing. |
| down, up | down, left | The wrong word came from neither label. |

The first pattern gives exactly one playback match. The second gives zero. In the second trial of the first row, the word playing is “down.” If you reverse which trial is correct, the argument still works.

The output changed in 150 pairs. Twelve changes are already spoken for because a pair solved in both directions must have produced two different words. That leaves at most 138 changes for all 999 single successes. **At least 999 − 138 = 861** kept the same answer and therefore matched playback on their error.

<!--figure-->

## Why the other end is 1,275

The lower bound spends all 138 remaining changes on pairs with one success. For the upper bound I can spend them on pairs with zero successes. There are 165 of those, so there is room.

A twice-wrong pair with an unchanged answer contributes zero playback matches. The answer has to be a third word. A twice-wrong pair with a changed answer can contribute two. For example, the user targets are “down, up” and the predictions are “up, down.”

Move one change from a single success to a double failure. The single success now contributes one extra playback match. The double failure can contribute two more. Repeat 138 times and the count can reach `861 + 3 × 138 = 1,275`.

In the general case, let **S** count single successes, **F** double failures and **R** changes left after removing the pairs solved twice. Let **x** of those changes occur on double failures. Then

```text
max(0, R − S) ≤ x ≤ min(F, R)
fixed answers with one success = S − R + x
playback matches range from S − R + x
                         to S − R + 3x
```

The lower endpoint is possible because the vocabulary has enough other words for a changed double failure to miss both source labels twice. The upper endpoint is possible by swapping the source labels. These are tight bounds given the four counts per seed alone. Individual prediction logs or additional constraints could narrow them.

I computed the range separately for each seed before adding it up. That matters when one seed runs out of double failures before it runs out of changes.

| Reference | Errors | Of those, matched playback |
| --- | ---: | ---: |
| None | 1,250 | 1,102 |
| Exact | 123 | 27–30 |
| 80% gain | 610 | 480–504 |
| 10 ms late | 1,329 | 861–1,275 |

## The control that changed my interpretation

Even **exact subtraction** leaves at least 27 wrong answers that match playback. In this digital mixer the recognizer only needs to classify the remaining word. An ordinary classification error can land on the label of the source I removed. Seeing the label in the output cannot tell me that echo caused the error.

I would log two things separately in the next version of this test. First, the confusion counts for the exact-reference condition, grouped by user and playback word. Second, a paired transition table for the same recordings after the reference changes. I want to count cases that moved from a correct user label to the playback label, and cases that went the other way. The aggregate tables here cannot recover those transitions.

There is another decision downstream. Even a perfect transcript of an overlapping “yes” leaves open whether the user wants the assistant to stop. [Full-Duplex-Bench v1.5](https://arxiv.org/abs/2507.23159) distinguishes interruptions from backchannels and other overlapping speech. I would test the turn policy separately before wiring recognition directly to a stop command.

[Source of the counts](/examples/duplex_lab.py) · [Split and pairing audit](/experiments/full-duplex-speech/splits.json) · [Check the bounds offline](/duplex/#evidence)
