---
title: "A Fixed Editor Matched All 72 Programs"
description: "I gave a fixed rule the same number of reads and proposals as an evolving editor. The first generation took different paths to the same programs."
topic: "RSI"
tags: ["recursive self-improvement","recursion","inheritance","self-editing","counterexample","controls","8B","matched budget","negative results"]
date: 2026-12-27
order: 12
draft: false
dataFigure: "rsi"
---

I closed one of my recursive self-improvement experiments after writing a short program that never changed its own editing rule. It produced the same 72 programs as the system that inherited an editor.

The most revealing part was the first generation. In 17 of 24 comparisons the two editors had read different evidence on their way to the same result.

## What passed from one generation to the next

In this small, hand-coded environment, a program had three fields. One determined how it chose a channel after reading a routing cue. A second told it what to do when evidence was incomplete. The last controlled the orientation of its answer.

Each of 12 experimental blocks started with the same initial design and produced two first-generation targets, A and B. In the next generation an editor could revise A, cross over to B, or face one of two controls. One control removed useful information. The other made the decision irrelevant to the score.

That gives six comparisons per block. I compared all three fields of the winning programs, including on ties. The 72 artifacts share 12 histories.

## Why a replay wasn’t enough

My first check reconstructed the winning editor from the full history. It worked, but it also rescored old proposals. A replay that gets extra computation is a weak answer to a question about the value of inheritance.

So I wrote a second control. Start at the same initial program. Read the cue and take three readings from the channel it indicates. Build four candidates from the two binary choices about querying and fallback. Evaluate each candidate on 16 cases and the parent on the same 16. Use a common tie order and replace the parent only on a strict improvement.

The fixed controller generated its own A and B. It edited those targets and only then opened the original winners for comparison. I wrote this controller **after** seeing how the sandbox worked. It answers whether a simpler mechanism could explain the saved results. Finding the rule unaided is a different problem.

<!--figure-->

Across the 72 comparisons each procedure spent 288 diagnostic reads, 288 proposals, 4,608 candidate validations and 1,152 parent validations. Those counts leave out development time and say little about equal wall-clock cost.

## The branch that never ran

In generation one, the diagnostic could change the order of proposals. Every run still evaluated all four combinations. The common tie order erased the effect of proposing one of them earlier.

All 24 first-generation winners followed the cue. That guaranteed a complete three-bit reading in the next round. The fallback for missing evidence was unreachable. Under that condition the two editors produced the same candidate set. The archived check covered four routes, eight readings, eight targets and four settings for the remaining editor fields, or 1,024 combinations.

Ignoring the cue broke the match. Only seven of twelve main edits and six of twelve cross-edits still agreed. **The cue mattered.** A fixed rule could exploit it just as well in this environment.

## A separate 8B pilot

The model experiment used a different program representation. A frozen [Qwen3-VL-8B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct) saw 16 historical attempts and a new diagnostic. It wrote five characters, one channel for each of four contexts and a bit controlling whether to invert the result. The prompt and the selection procedure stayed fixed. Four candidates competed on 16 development cases per edit.

| Program scored | Expected accuracy |
| --- | ---: |
| First-generation parent A | 58.33% |
| A edited by the inherited editor | 61.46% |
| A edited by the original editor | 61.46% |
| Rewrite from scratch | 60.42% |

I could calculate the expected accuracy of each frozen program exactly under the simulator. A wrong channel leaves a fair guess. On the right channel, the inversion bit determines whether the answer is right or wrong. I averaged over the four equally likely contexts, then over 12 blocks.

Against the original editor, inheritance won one block, lost one and tied ten. Only nine pairs selected the same program. Six pairs had identical prompts. The descriptive 95% paired interval for the score difference was −3.39 to +3.39 percentage points. This is a small pilot with many ties. Equal means leave substantial uncertainty.

The exact 72-program match belongs to the hand-coded sandbox alone. I stopped that line of work because its candidate space gave the fixed editor such a direct route to the same winners. For the next diagnostic I kept the update formula fixed and asked [how much apparent learning could come from memory alone](/notes/rsi-memory/).
