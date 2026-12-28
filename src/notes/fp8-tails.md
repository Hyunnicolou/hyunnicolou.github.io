---
title: "What two capped transcripts do to word error rate"
description: "Two recordings accounted for nearly half the word edits. Removing them barely changed one comparison. In a separate study, a single talk changed almost everything."
author: "Jiaqi Guo"
topic: "Inference"
tags: ["FP8","audio inference","A100","H100","Voxtral","Qwen3-Omni","long-form","TED-LIUM","capped outputs","WER","insertions"]
draft: false
date: 2026-12-28
order: 18
dataFigure: "fp8Note"
---

Two of 54 Voxtral recordings reached the 4,096-token generation limit. Drop them and BF16 word error rate falls from 26.72% to 15.04%. FP8 falls almost exactly as far.

I kept both recordings in the headline score. Someone waiting for a transcript still has a problem when generation hits the limit. But I wanted to know whether the problem was specific to the cache format.

## The denominator changes, too

These are the initial natural-stop runs on A100, with a 1 GiB cache in each format. The 54 clips came from 18 [TED-LIUM 3](https://arxiv.org/abs/1805.04699) talks with three nominal durations per talk. A second pass in the [capacity study](/notes/fp8-capacity/) reused those clips. I count the first pass only.

For corpus WER I add word substitutions, deletions and insertions across recordings, then divide by the total reference word count. Each reference word gets the same weight. Taking the average of 54 recording-level percentages would answer a different question.

<!--figure-->

The same two recordings hit the cap in both formats. Their references contained 1,414 words, just under 5% of the corpus. BF16 accumulated 3,535 edits on them, or 46.5% of its total. FP8 accumulated 3,536. Both had exactly 3,315 insertions on these clips.

Insertions can take WER above 100%. A cap can coexist with far more predicted words than reference words. It tells me why generation stopped. The count alone can’t tell me whether the model repeated a passage, transcribed material missing from the reference or produced unrelated text. I’m making no listening judgment here.

## A big change to the score, a small change to the contrast

Across all clips the two caches differed on 19 normalized transcripts. FP8 added ten edits. Nine of those ten net edits remained after I excluded the capped pairs.

```text
All clips     100 × (7,610 − 7,600) / 28,441 = +0.0352 pp
Uncapped      100 × (4,074 − 4,065) / 27,027 = +0.0333 pp
```

The 95% paired interval for the full comparison was [−0.011, +0.078] percentage points. I used the archived 10,000 draws that resampled whole talks, so each talk’s three clips stayed together. Conditioning on successful stopping is a sensitivity check. In another study that condition might select different recordings in each arm.

## How much depends on the deadline?

For the same 54 clips I checked the [16 timing rules in the table above](#limits). At a maximum mean token spacing of 40 ms, loosening the first-token limit from 8 to 16 seconds raised BF16 from 33 to 39 passes. FP8 stayed at 45. The apparent advantage halved, from 12 requests to six. Neither change could make a capped generation finish naturally. Only the original 8 s and 40 ms rule was fixed before the sensitivity check.

## A single talk that changed the answer

I applied the same question to the [11 full talks in our public Qwen3-Omni study](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/data/tedlium_wer_jiwer.json). Those ran on H100s with four-way tensor parallelism and an 8,192-token output limit. None reached it.

Here the totals were 1,521 BF16 edits and 1,999 FP8 edits over 27,483 reference words, a gap of +1.739 points. Leaving out the talk with the largest increase reduced it to +0.203 points. That single talk contributed 424 of the 478 extra edits.

An automatic filter for length-limit hits would have removed the two Voxtral cases and kept every Qwen3-Omni case. It would have missed the most influential disagreement between formats. I keep the full 11-talk estimate and show the deletion as a post hoc diagnostic.

## What happened on separate continuous audio?

A third sample used 30 previously unused talks from the TED-LIUM 3 speaker-adaptation training partition. The selection favored six to ten minutes of densely annotated speech with short gaps. Voxtral ran one request at a time on A100 with 4 GiB of cache, a 16,384-token context and an 8,192-token output limit. All stopped naturally.

Eighteen normalized transcripts changed. Yet the total went from 5,879 to 5,877 edits over 42,910 words, a difference of −0.0047 points with a paired talk interval of [−0.035, +0.024]. Removing stand-alone unknown markers and joining separated English suffixes changed the denominator to 40,012 words and the difference to −0.0225 points.

I can’t pool these samples. They differ in model, hardware, recording selection or decoding load. What I can reuse is the reporting habit. Keep failures in the primary score, show their contribution to each system’s errors, and then ask how much they move the paired difference. That last calculation is the one I’m most likely to miss when the failure looks spectacular.

---

Data from the [public study](https://github.com/Hyunnicolou/fp8-kv-audio-llm/tree/68b236383ac23c06e650d5a5bce84ab27a2bb118/data) by Guo Jiaqi, Sun Ying, Wu Yue, and Guo Fengyi, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I revisited the public H100 comparison and calculated the influence of the largest increase. The A100 clip and continuous-talk tables are separate follow-ups. All [published counts](/data/fp8.json) are aggregates.
