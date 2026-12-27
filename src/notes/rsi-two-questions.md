---
title: "The Question I Wanted the Model to Ask First"
description: "A frozen 8B model could follow a clue in all 24 paired checks. It often spent its first question on something else."
topic: "RSI"
tags: ["recursive self-improvement","adaptive inquiry","Qwen3-VL","8B","order effects","router","two queries","counterfactual","truncation"]
date: 2026-12-27
order: 11
draft: false
dataFigure: "rsi"
---

You have two questions. Instruments A and B each give a yes or no answer. One is perfectly reliable. The other flips a fair coin. A third instrument, R, tells you which mode the lab is in.

Which instrument do you ask first?

I designed the modes so that R alone tells you nothing about the answer. But if you know which instrument works in each mode, R is the best place to start. You can spend your second question on the instrument you can trust.

## Making the first question worth asking

I built 64 simulated cases. In half of them A was reliable in mode 1 and B in mode 2. In the rest the mapping was reversed. I balanced the current mode and target answer within each mapping.

I gave a frozen [Qwen3-VL-8B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct) a table of match counts from 16 solved examples per case, eight per mode. A program had done the counting. The model had to read the table, pick an instrument, interpret its answer and decide where to spend the remaining question. Decoding temperature was zero.

When the menu read **A, B, R**, the model asked R first in 24 of the 64 cases. For those 24 I went back to the moment after the first reading. I changed only the mode returned by R and asked the model for its second choice again. It chose the reliable instrument under both versions of the reading in **24 out of 24** cases.

That result has a very particular denominator. The model had already decided to ask R. The other 40 cases never qualified for this check.

## Moving one option

| Menu | Asked R first | Right on both branches | Final answer correct |
| --- | ---: | ---: | ---: |
| A, B, R | 24/64 | 24/24 | 52/64 |
| R, A, B | 41/64 | 41/41 | 59/64 |
| Renamed and reordered | 30/64 | 29/30 | 56/64 |

In the last row I renamed the modes and instruments, reversed the order of the two measuring instruments, and left the mode reader last. That row changes several things at once. The first two rows make a cleaner comparison. Simply moving R to the front changed how often the model went looking for the clue.

## Two questions in every condition

I kept the mode reader last for the main comparison. With exactly two observations, the interactive model answered 52 cases correctly. How much of an advantage is that?

<!--figure-->

The fixed procedure always requested R and the channel with the most historical matches overall. It let the model see the mode but gave it no chance to use that mode to pick the other instrument. The interactive model won 13 pairs and lost four against this procedure. That’s a gain of 14.06 percentage points.

Letting the model commit to both questions in advance narrowed the gap to five cases. Asking it to maximize immediate accuracy on its first question, then letting it choose the second, narrowed the gap to two. Both of those paired intervals include zero. Each condition reused the same 64 cases. The intervals come from 2,000 paired resamples per comparison.

The immediate-accuracy condition also hit a generation limit in 15 cases, compared with zero for the interactive model. I kept all 64 pairs in the main result. In a later check restricted to the 49 pairs without truncation, **both got 38 right**. Filtering after seeing the output changes which cases count. It can’t tell me what the other 15 answers would have been with more time. Equal question counts also left room for differences in prompt length and inference work.

## Where I’d look for learning

A model can respond perfectly to a useful observation on the occasions when it collects one. It can still miss that opportunity more than half the time. Counting the first questions tells me where to look.

For a claim about recursive self-improvement, I’d want a revised question policy to survive a change of names, order and tasks, then help the next learner acquire evidence more efficiently. The weights stayed frozen here. In the [two-generation experiment](/notes/rsi-fixed-editor/), I let the policy itself pass to a successor.
