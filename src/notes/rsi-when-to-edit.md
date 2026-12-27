---
title: "When Feedback Made the Fix Worse"
description: "Rules written by an 8B model beat the masked control but lost 7.44 percentage points to keeping the original predictions."
topic: "RSI"
tags: ["recursive self-improvement","feedback","8B","Qwen3-VL","transfer","pandas","YAML","Mistune","negative results","local update","ablation"]
date: 2026-12-27
order: 15
draft: false
dataFigure: "rsi"
---

I gave a frozen 8B model 40 examples of past decisions and asked it to write a rule for correcting old predictions. With the outcomes visible, its rules scored 75.41%. Hide the outcomes and the score fell to 71.78%.

That was the comparison I wanted to win. The one that decided whether I’d keep going was much simpler. **Keeping every old prediction scored 82.85%.**

## Which answers need changing?

In an [earlier experiment](/notes/rsi-two-bits/), choosing one of two complete implementations made the decision problem too small. This time I took the new implementation away from the editor. It had to predict a binary outcome for each unseen input. Its only action was to keep or flip that input’s old answer.

I used five software tasks for development, covering version strings, validation, integer conversion, dates and email addresses. The three pilot tasks used different projects. Both sets included date parsing, so the separation by project still left some overlap in subject matter.

| Pilot question | Inputs | Answers that changed |
| --- | ---: | ---: |
| Did pandas parse the second date? | 85 | 45 |
| Did a YAML scalar become a non-string? | 98 | 31 |
| Did Mistune render emphasis? | 215 | 42 |

The first case compared pandas 1.5.3 and 2.2.3. I called `to_datetime` on a fixed first date and a variable second string, with invalid values coerced to missing. The second used one ruamel.yaml parser under the 1.1 and 1.2 schemas. The third checked for emphasis or strong-emphasis tags in Mistune 0.8.4 and 3.1.3. I used designed inputs and actual library outputs. The change rates describe this collection.

For each project I shuffled 64 groups of four probes, two whose answers changed and two whose answers stayed the same. I removed all four from the targets. For each group I scored four scenarios, crossing the old or new deployment with either clean responses or a single probe answered by the other version. Targets always followed the main deployment.

That gives many decisions but only **three pilot projects**. The same inputs recur across groups. I averaged within projects and gave each project one third of the final score.

## The part the model wrote

For each target, I measured similarity to probes where the old answer was wrong and to probes where it was right. In each set I kept the maximum along five dimensions. Did the old answers agree? How similar were the character pairs, character types, prefixes and lengths?

I supplied these ten numbers and a fixed rule that forbade an edit until at least one probe contradicted the old answer. The model wrote a single Boolean expression to decide when to flip. I supplied the memory and the feature computation. The model never saw the pilot labels or the new implementation.

I used [Qwen3-VL-8B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct) with frozen weights on a Colab T4. In each of eight generation blocks, I sampled eight examples from each development project where a probe had contradicted the old answer. The masked condition hid only the column saying whether a flip was correct. Two further conditions independently sampled the same instructions with no examples.

Every condition produced two candidates per block, for 64 in total. I used temperature 0.7, top-p 0.9 and caps of 2,048 input and 192 output tokens. The prompts differed in actual length. I used the first candidate for the primary comparison and two probes for scoring. The other probe counts are diagnostics of the same rules.

<!--figure-->

## Did feedback help it find the right mistakes?

At two probes, the rules written with labeled examples corrected 5.53% of all targets and broke 12.97%. Masking outcomes led to 7.82% corrected and 18.89% broken. Showing outcomes saved more good answers than it cost in missed corrections. That explains the 3.63-point advantage over masking.

The instructions-only rule barely intervened. It changed about 0.52% of targets and finished 7.34 points ahead of the labeled condition. It won six of the eight generation blocks. Those blocks reused the same development projects.

| How the model wrote the rule | First draw | Best of two on development data |
| --- | ---: | ---: |
| Labeled examples | 75.41% | 76.92% |
| Outcomes masked | 71.78% | 75.38% |
| Instructions only | 82.75% | 82.77% |
| Independent draw, same instructions | 81.25% | 81.32% |

For the second column of scores I selected on development data only, breaking ties in favor of the first draw. Neither selection method rescued the labeled condition. Its first draw lost to doing nothing on every project, by 1.48 points on pandas, 8.36 on YAML and 12.47 on Mistune.

## An editor that flips the same number at random

After seeing the results, I asked whether the rules showed any skill at *locating* errors given how often they edited. Within each probe group, deployment, transient setting and candidate, I kept the number of edits fixed.

If a fraction *p* of the old predictions are wrong, one uniformly placed flip gains a point with probability *p* and loses a point with probability *1 − p*. For an edit fraction *r*, the expected change in accuracy is **r × (2p − 1)**. I averaged those expectations within the same groups used for scoring.

The labeled rules edited 18.51% of predictions and lost 7.44 points. Random placement at their own edit counts would lose 7.31 points in expectation. That leaves a difference of −0.13 points. The masked rules were 0.40 points below their own matched control. Most of the apparent advantage over masking was already present in how many edits each condition made and where it spent that budget across scenarios.

This is a diagnostic I constructed afterward. It borrows the actual edit counts. It could not have told me in advance how many edits to make.

## Why four probes looked worse

Accuracy with labeled examples fell another 5.43 points from two probes to four. Of that drop, 5.04 points came from cases where the first contradiction arrived on probe three or four. Until then the interface had forced the rule to keep the original prediction. More evidence also gave a poor editor more occasions to act.

Two expressions exceeded an unadvertised limit of 100 syntax-tree nodes. The primary scoring kept the old answers for both and counted them. Raising the limit to 200 afterward made all 64 expressions executable and reduced first-draw accuracy with labels to 73.88%. An earlier out-of-memory attempt produced no complete candidate. I restarted with the same prompts, seed and generation limits.

## Why I stopped here

My development winner, a 48-tree Extra Trees classifier, scored 82.06% on the pilot. The labeled rules failed to beat that fixed method, the no-history control or the keep-everything policy. On old deployments they also harmed 4.98% of targets, compared with 1.09% for the tree ensemble.

I stopped before recursive editing. This pilot tested a prerequisite I cared about. Could a model use examples of past corrections to write a rule worth applying once on new projects? With this evidence summary and these three projects, I would have left the answers alone.
