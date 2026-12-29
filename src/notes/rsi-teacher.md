---
title: "A Better Teacher, a Better Student?"
description: "I tracked 71 versus 29 runnable puzzles through two rounds of filtering. The students split 164 changes evenly, after five optimizer updates versus two."
topic: "RSI"
tags: ["recursive self-improvement","model training","Qwen3-VL","4B","teacher","student","self-play","LoRA","negative results","paired bootstrap"]
date: 2026-12-27
order: 10
draft: false
dataFigure: "rsi"
---

I trained a 4B model to write visual puzzles. In 400 attempts it produced **71 distinct runnable puzzles**. The frozen model produced **29**. I trained a fresh student on each teacher’s output. The updated teacher’s student finished 0.036 percentage points behind, despite getting five optimizer updates to the other student’s two.

Where did the extra 42 puzzles go? In the first screening pass, the solver missed every attempt on 22 more puzzles and got every answer right on 16 more. That leaves a net gain of four puzzles with both successes and failures, the combination my training rule needed.

*Expanded 29 December 2026. [One-page brief (PDF)](/rsi-teacher-transfer.pdf) · [Selection counts (CSV)](/data/rsi/teacher-funnel.csv) · [Benchmark scores (JSON)](/data/rsi/teacher.json)*

## How the teacher got to 71

I used [Qwen3-VL-4B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct) in two roles. The teacher wrote a program to draw a puzzle and print a question and answer. The solver saw the image and question. I wanted a teacher that could find problems just difficult enough for the solver to learn from.

In a preliminary search, 560 attempts yielded 86 distinct runnable puzzles. A frozen solver got at least one answer right on 36. I fitted a low-rank adapter to the code for 17 puzzles that produced mixed results and five that the solver always answered correctly. Each mixed example received three times the weight of an easy one. The teacher had six optimizer updates. Its training objective rewarded reproducing selected programs. It never received a reward for improving a new student’s test score.

I then gave both teachers the same generation seed and 50 attempts in each of eight categories. I could extract code from every response. The large difference appeared when I ran the programs and checked their output.

| Check | Frozen | Updated |
| --- | ---: | ---: |
| Code extracted | 400 | 400 |
| Program ran and output passed checks | 42 | 108 |
| Removed as duplicates | 13 | 37 |
| Distinct runnable puzzles | 29 | 71 |

A pass required a successful exit, a readable image within the size limits and nonempty question and answer fields. I dropped a puzzle if its lowercased question repeated, or if its category, answer and coarse image signature matched an earlier puzzle. These checks can’t tell me whether a diagram supports a unique answer.

The updated teacher gained 66 passes and lost 24 more to duplication, leaving **42 additional puzzles**. It actually kept a slightly smaller fraction of its passes, 65.7% against 69.0%. The overall yield rose from 7.25% to 17.75%. The records locate the improvement before deduplication. They don’t separate better programming from better compliance with the output format.

I also checked for recycled questions across rounds. Five frozen and nine updated puzzles reused the exact wording of a question in the 86-puzzle pilot, ignoring case. Excluding those leaves 24 and 62. This retrospective check can discard genuinely different diagrams with the same question. It can also miss paraphrases.

## A puzzle gets two chances to qualify

For each distinct puzzle I drew six answers from the frozen solver. I’m comparing counts in two pools here. An individual puzzle in one pool has no natural counterpart in the other.

| Correct answers out of six | Frozen | Updated |
| --- | ---: | ---: |
| None | 22 | 44 |
| One through five | 4 | 8 |
| All six | 3 | 19 |

Every puzzle with at least one success advanced. That left 7 and 27 puzzles. Before training, I drew six answers again, with a new seed and a higher sampling temperature, 0.8 after 0.6. I kept a group only if this **second** draw contained both a correct answer and a mistake.

The updated teacher went from eight mixed groups to nine. I matched the puzzle IDs to see what that one-group increase hid. Six stayed mixed, two dropped out and three entered. All three entrants had gone from six correct answers to five. A single miss made each eligible. In the frozen pool the same four groups stayed mixed.

There’s a simple reason to expect some movement. If each answer independently succeeds with probability *p*, six draws are mixed with probability 1 − p⁶ − (1 − p)⁶. Even at 90% accuracy, that’s about 47%. This is an illustration. The two draws here used different temperatures, so they can’t measure repeatability under identical conditions.

The updated teacher supplied nine training groups spanning five categories, against four spanning two. Per 100 distinct runnable puzzles, that works out to **12.7 versus 13.8** training groups. The larger pool supplied more groups at a similar observed rate. Removing the repeated question texts I found earlier leaves six groups versus three. I haven’t retrained on that subset.

## What reached the students

Both students started from the same base model. I retained up to two distinct correct completions and one incorrect completion per mixed group. The frozen teacher supplied seven positives and four negatives. The updated teacher supplied 17 and nine. I evaluated the final adapters on eight equally weighted benchmarks with 400 items each. I checked that both students saw the same evaluation IDs and reference answers. The 150 development IDs per suite were disjoint from its test IDs. This check cannot rule out pretraining overlap.

The updated teacher’s student beat the untuned base by 0.78 percentage points. The frozen teacher’s student beat it by 0.82. Switch the comparison below to see why the choice of baseline changes the story.

<!--figure-->

The updated teacher’s student scored **79.087%** against **79.123%** for the frozen teacher’s student. The updated-minus-frozen difference was **−0.036 percentage points**. The recorded 95% interval ran from −0.817 to +0.746 points, using 5,000 bootstrap draws of paired test items within each suite. I trained one student per condition. The interval describes item variation for those two fitted models. It cannot establish equivalence or measure training-seed variation.

I went back to the 3,200 paired scores. The updated teacher’s student won 82 times, lost 82 times and tied 3,036 times. Why does a tie in wins and losses give a nonzero difference? The seven binary-scored suites, including ChartQA with its relaxed accuracy rule, contributed 80 wins and 81 losses. On DocVQA, two gains in normalized edit similarity added 0.0242 score units together. A single loss cost 0.1667. The net change was −1.1425 score units across 3,200 items.

Even the sign depends on the benchmark mix. On AI2D the student gained 16 answers and lost 26. On MMBench it gained 12 and lost four. When I left out one suite at a time, the mean difference ranged from −0.327 points without MMBench to +0.316 without AI2D. I keep all eight in the main result. The omissions are a sensitivity check I made after seeing the scores.

## Why two epochs gave me two updates or five

The frozen teacher’s student had 11 examples in its training list. The other had 26. With two passes and an optimizer update every 12 examples, the scheduled counts were 22 and 52 example presentations. Rounding up gives **two updates versus five**, exactly what the run recorded.

There’s a second difference hiding in those counts. The cosine learning-rate schedule stretched or compressed to fit each run. Both runs started at 0.000012. At update two the scheduled rates were already **0.00000660** and **0.00001097**. Both runs ended on partial batches, with ten and four examples scheduled for the final updates. Taking the second checkpoint from a longer run would still leave two different training histories.

I had planned to subsample the larger pool to the smaller pool’s group count. That comparison required at least eight frozen groups. I had four, so it never ran. Equal group counts alone would still allow different numbers of correct completions. A comparison with 400 handmade tasks gave the student 299 examples and 50 updates. A second round reached 78.901%, but it inherited the previous student and changed the seed, learning rate and update constraint. Neither comparison isolates the teacher’s contribution.

## What other experiments can tell me

**Can an adaptive generator help at a fixed solver budget?** In [Spatial-Zero, Table 2](https://arxiv.org/pdf/2611.30424v2#page=7), a solver trained for 45 steps scored 48.90 across six benchmarks with fresh tasks from frozen generators. Updating the proposer and coder alongside it raised the mean to 50.53. [RuleZero, Table 3](https://arxiv.org/pdf/2612.23921#page=8) also reports a visual-math gain, from 63.1 to 65.0, with an evolving synthesizer in a shared model. Both preprints follow a learner inside the loop. My question is whether I could hand the resulting teacher to someone with a fresh learner.

**What makes a reusable teacher?** [Sundaram and colleagues, Section 5.2](https://arxiv.org/pdf/2601.18778v3#page=9) sampled 128 math questions per teacher and trained fresh students alongside hard real examples. A teacher rewarded for student progress produced more consistent results on MATH, though some initial-teacher runs did just as well. The curves overlapped more on OlympiadBench. In a separate visual [curriculum study, Table 3](https://arxiv.org/pdf/2612.29446#page=9), rewarding progress on verified questions beat frozen selection by 1.30 points at 8,000 updates. Selecting by uncertainty alone finished slightly below frozen selection. I’d measure progress on independent examples before treating a mixed group as valuable.

**Can a stronger training set fail to transfer?** [VisualSphinx, Table 2](https://arxiv.org/pdf/2505.23977v2#page=13) raised a 7B model’s score on its own puzzle benchmark from 29.30 to 55.94, while VisuLogic moved from 24.40 to 26.50. [Enigmata, Section 5.4](https://arxiv.org/pdf/2505.19914#page=8) found that increasing puzzle data at a fixed checkpoint helped on related puzzles and eventually hurt performance outside that distribution. [SPARQ](https://arxiv.org/pdf/2506.06499#page=5) found more distinct skill combinations under a diversity objective, yet the simpler static sampler scored 47% against 44% on MATH. My five categories provide a reason to measure coverage. They give me no estimate of its value.

One failure mode deserves an explicit check. The [MM-Zero ablation](https://arxiv.org/pdf/2603.09206#page=9) found examples that put the answer in the image when solvability was rewarded too strongly. I haven’t established that this happened here. I’d audit a blinded sample for answer leakage and ambiguous diagrams, and compare against a solver that only sees the question.

## The matched test I would run

I’d keep two separate results. For **yield**, rerun the entire pipeline with 400 attempts per teacher and publish every pair of counts, including runs with no usable groups. For **transfer**, ask whether switching the source of a fixed-size training set changes a fresh student’s score. This is a proposed experiment.

1. **Build paired pools.** Pair the prompt schedule and sampling seeds across teachers. Repeat teacher fitting and generation independently across seed pairs. Freeze a larger generation budget for the transfer study using a separate feasibility pilot. Draw six eligible groups uniformly without replacement per teacher. Report every shortfall. The transfer comparison applies only to pairs where both teachers can supply six groups.
2. **Make one full batch.** Take one correct and one incorrect completion per group. Each arm now has six distinct problems and 12 examples with the same signed weights. Reuse that batch for five updates. This deliberately changes the original recipe to match exposure. Report token counts and generation cost separately. Equal steps needn’t cost equal compute, a distinction discussed by [Shallue and colleagues](https://www.jmlr.org/papers/volume20/18-789/18-789.pdf#page=11).
3. **Pair the training runs.** Clone the starting weights and adapter initialization, reset AdamW, disable projection in both arms and use the same five-step cosine schedule. Save steps two and five from each trajectory. Compare teachers at step five as the primary test. Compare them at step two and report how the gap changes from two to five as secondary checks. Never select the better checkpoint after seeing the test.
4. **Keep an independent test.** Lock a minimum useful effect, seed count and scoring rule using pilot variance before opening a new test set. Report every paired difference. Resample independent seed pairs and matched items within suites, following the distinction in [MultiBERTs](https://arxiv.org/pdf/2106.16163#page=6). If several students share a teacher fit, keep them together when resampling that fit.

A persistent advantage at five steps would support better transfer under that selection rule. A narrow interval within a predefined equivalence margin would support similar transfer. A wide interval spanning both useful gains and losses would leave the question open. That last distinction matters most for this pilot. I can trace how the teacher produced more training material. I still don’t know which teacher I’d choose for a new student with five updates to spend.

## Training and audit notes

I used rank-32 LoRA for both roles. The teacher used two epochs of weighted next-token prediction at an initial learning rate of 0.00002. The students used AdamW, weight decay 0.01 and a cosine floor of one tenth the initial rate. I multiplied the negative mean completion log probability by +1 for a correct answer or −0.25 for an incorrect one. Both objectives added 0.05 times half the mean squared difference in token log probabilities from the frozen reference, clipping differences to ±2.5. The student of the updated teacher saved a direction for the next round. Its initial direction bank was empty and the run recorded zero projection removed.

The [selection table](/data/rsi/teacher-funnel.csv) reports count differences as updated minus frozen. The four overlap rows partition the puzzles that passed screening. The example rows count individual completions. The [suite table](/data/rsi/teacher.json) gives the ingredients for the paired score arithmetic on a zero-to-one scale. These aggregates cannot reconstruct the bootstrap samples or retrain the adapters. The reanalysis uses existing runs. The [next study](/notes/rsi-two-questions/) gives a frozen model two questions to spend.
