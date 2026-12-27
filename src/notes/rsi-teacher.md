---
title: "A Better Teacher, a Better Student?"
description: "A 4B model wrote more usable puzzles after training. The students traded 82 gains for 82 losses across eight benchmarks."
topic: "RSI"
tags: ["recursive self-improvement","model training","Qwen3-VL","4B","teacher","student","self-play","LoRA","negative results","paired bootstrap"]
date: 2026-12-27
order: 10
draft: false
dataFigure: "rsi"
---

The student I trained on puzzles from an updated teacher beat the original model by 0.78 percentage points. That looked promising until I checked the student whose teacher had never been updated. It beat the original by 0.82 points.

I went back to the 3,200 paired scores. The updated teacher’s student scored higher on 82 items, lower on 82 and exactly as well on the other 3,036. The count is a tie. The score is a little more interesting.

## Two jobs for the same base model

I used [Qwen3-VL-4B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct) for two jobs. As a teacher it wrote small programs that drew visual puzzles and supplied the answers. As a student it tried to solve the puzzles from their images. A useful puzzle for this training loop had to produce both correct and incorrect responses in six attempts. An impossible question and a trivial one both failed that test.

In an initial search, 560 attempts yielded 86 distinct runnable puzzles. The base solver got at least one answer right on 36 of them. I trained a low-rank adapter for the teacher on the code for 17 mixed-outcome puzzles and five easy ones, weighting the former three times as heavily.

Then I gave the original and updated teachers the same generation seed and 400 attempts each. I checked their questions against the same frozen solver. Here’s what survived.

| Stage | Original teacher | Updated teacher |
| --- | ---: | ---: |
| Distinct runnable puzzles | 29 | 71 |
| Solved at least once | 7 | 27 |
| Mixed outcomes in screening | 4 | 8 |
| Mixed outcomes in student sampling | 4 | 9 |
| Training examples | 11 | 26 |
| Optimizer steps | 2 | 5 |

The eight and the nine come from different draws. Student training sampled six answers again for every puzzle that had passed the solvability check. A question could move into or out of the mixed group.

## What the students learned

Both students started fresh from the same base weights. I gave each benchmark the same weight, using 400 test items per benchmark. The run checked that the 150 development IDs per benchmark did not overlap its test IDs. That check says nothing about the base model’s pretraining data.

<!--figure-->

The handmade-puzzle baseline in the chart used 400 tasks generated from human-written templates. That student had 299 training examples and 50 optimizer steps, so the comparison also changes the training budget.

On the diagram questions in AI2D, the updated teacher’s student won 16 pairs and lost 26. On MMBench it won 12 and lost four. Even MathVista, where the two means were identical, had eight gains and eight losses.

DocVQA explains why the overall score can move when the counts tie. Its normalized edit-similarity metric gives partial credit. The two improved answers gained a total of 0.0242 score units. One worse answer lost 0.1667. ChartQA used relaxed accuracy and the other six suites used accuracy.

Averaging the unrounded scores gives **79.087%** for the updated teacher’s student and **79.123%** for the static teacher’s student. The difference was −0.036 percentage points. The recorded 95% paired bootstrap interval was **−0.82 to +0.75 points**. It came from 5,000 resamples of paired items within each suite. There was only one training run per condition. The interval cannot tell me how much the result would vary across training seeds.

## The comparison I couldn’t make

The static teacher produced only four mixed groups during training. The planned equal-size comparison required at least eight on that side, so it never ran. Even with an identical generation budget the two students received different amounts of training. I can compare the two procedures as run. I can’t isolate the value of one teacher’s puzzles at a fixed number of updates.

A second round continued from the updated student, changed the seed and learning rate, and used a stored update direction. Its score was 78.901%. That is a useful record of where the run ended. It gives me no clean estimate of the effect of adding a generation.

For a repeat, I’d separate two questions. With 400 attempts, which teacher supplies more trainable questions? With a fixed number of student updates and several independent training runs, which teacher transfers more skill? The first question already has an interesting answer here. The second is still open.

## Training details

The teacher used rank-32 LoRA, two epochs of weighted next-token prediction, a learning rate of 0.00002 and six optimizer steps. For each retained student problem I used up to two distinct correct completions with weight +1 and one incorrect completion with weight −0.25. The objective was negative mean completion log probability times that weight, plus 0.05 times a quadratic penalty on token log-probability differences from the reference model. The penalty used half the mean squared difference after clipping to ±2.5.

Both first-round students used rank-32 LoRA, AdamW with an initial learning rate of 0.000012, cosine decay, gradient accumulation over 12 examples and two epochs. I evaluated the final adapters. The updated arm also saved its update direction for the next round. The bank started empty and the run logged zero projection removed in this first round.

If you want to see how much of this puzzle survives without any training, the [next note](/notes/rsi-two-questions/) gives a frozen model two questions to spend.
