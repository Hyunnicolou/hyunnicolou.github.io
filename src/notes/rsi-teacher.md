---
title: "A Better Teacher, a Better Student?"
description: "A teacher wrote 71 runnable puzzles against 29. I matched the training budget across eight new student pairs. Only 21 of 1,024 test questions ever changed score."
topic: "RSI"
tags: ["recursive self-improvement","model training","Qwen3-VL","4B","teacher","student","self-play","LoRA","negative results","paired bootstrap"]
date: 2026-12-27
order: 10
draft: false
dataFigure: "rsi"
---

In my first run, a trained teacher wrote **71 distinct runnable puzzles** in 400 attempts. With the same budget, the frozen teacher wrote **29**. The students got almost the same score. I had also given one student five optimizer updates and its partner only two. I couldn't tell how much the source of the puzzles mattered.

I repeated the comparison with eight pairs of fresh students. I gave each student six puzzles, twelve answers and exactly five updates. The fitted teacher produced more runnable puzzles in every pair. Its student scored higher in **one pair**, tied in one and scored lower in six.

On the four seeds I chose for the main comparison, changing the teacher moved the student's score by **−0.112 percentage points**. On four new training seeds, the gap was **−0.195**. I would use the fitted teacher to fill a queue of candidate puzzles. For a student with only six puzzles to study, I have little reason to prefer that source.

*Updated 30 December 2026 · [One-page brief (PDF)](/rsi-teacher-transfer.pdf) · [Methods](/data/rsi/matched-methods.md) · [Original 71 vs. 29 experiment](#where-the-71-and-29-came-from)*

In **recursive self-improvement (RSI)**, an improvement feeds back into the process that makes the next improvement. Here the chain ends with a fresh student. I never asked that student to teach its successor. The experiment tests a possible link in the loop and leaves recursion unproven. I keep [self-evolution through feedback from an open environment](/research/#self-evolution) as a separate research question.

In the [four-generation follow-up](/notes/rsi-generations/), I let each student write the next student’s training puzzles. I kept the test questions out of that loop.

<!--matched-->

## What the equal-step control isolates

Imagine a teacher supplies twelve usable puzzles and another supplies six. If I train on everything, the first student gets twice as much practice. If I sample six from each, I ask a narrower question. Given the same number of examples and optimizer updates, which source makes a better training batch?

Each seed starts from [Qwen3-VL-4B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct). I ask the model to write 560 programs that draw and label visual puzzles, then fit a low-rank adapter to a subset. A program gets more weight if a frozen solver sometimes succeeds and sometimes fails. The teacher learns to reproduce selected programs. Its loss has no term for how a student will perform on a future question.

I give the frozen and fitted teachers the same 1,200 prompts in the same order. I report the first 400 separately so that the budget matches the [original pilot](#where-the-71-and-29-came-from). The frozen solver samples six answers per distinct puzzle. If it gets at least one right, I sample six more at a higher temperature. A correct answer and a mistake in this second draw make the puzzle eligible.

I sample six eligible puzzles per teacher, without replacement. Each supplies its shortest correct answer and shortest incorrect answer. For each pair of students I restore exactly the same new adapter weights, clear optimizer state and use the same learning-rate schedule. Both students see their own twelve answers at every update. Step two is a checkpoint on the way to step five.

The loss pushes up the mean log probability of a correct answer and pushes down that of a mistake with one quarter of the weight. A quadratic penalty limits how far individual token log probabilities can move from their starting values. [The methods appendix](/data/rsi/matched-methods.md) gives the loss, learning rates, truncation rules and model revision.

This design lets the source change which topics appear, how hard they are and how long the answers are. It deliberately discards the chance to train on every extra puzzle. A teacher that saves generation time or supplies a bigger curriculum could still be useful even if the six-puzzle comparison comes out flat.

### What counts as transfer

I reserved 128 fresh items from each of eight benchmarks. I excluded the 150 development and 400 earlier test positions in every suite. I also checked the selected images for duplicate pixels. The test uses short direct answers, with up to 64 generated tokens. The earlier pilot allowed reasoning and used different items. I compare students **within** each experiment.

I chose a half-point margin before the main fits. On this scale, half a percentage point is roughly five fully correct answers in 1,024. DocVQA gives partial credit. Each suite gets the same weight.

For the interval, I resample complete training pairs and resample items inside each benchmark. The same items stay together for both students, all seeds and both checkpoints. The four replication seeds see the same test. They give a second set of training draws and no additional test questions.

## Five updates each

The students in a pair saw the same held-out questions. I subtracted the score of the student trained on the frozen teacher's puzzles from the score of its partner. A positive gap favors the fitted teacher. The columns give student scores, averaged over the eight benchmarks first and then over training seeds.

| At update five | Frozen source | Updated source | Gap (pp) | 95% interval (pp) |
| --- | ---: | ---: | ---: | ---: |
| Primary, four seeds | 76.604% | 76.492% | −0.112 | −0.439 to +0.171 |
| Replication, four new seeds | 76.623% | 76.427% | −0.195 | −0.610 to +0.171 |
| All eight, descriptive | 76.613% | 76.460% | −0.154 | −0.408 to +0.078 |

I calculated the gaps before rounding. The first interval fits inside my prespecified band of −0.5 to +0.5 points. The replication interval extends past the lower edge. Both intervals include zero and exclude a half-point gain. **A small penalty remains plausible.** The replication leaves room for a larger one. I would not declare the sources interchangeable across new training runs.

A tempting shortcut would have reversed the headline. At update two the replication favored the fitted teacher by 0.146 points. At update five it favored the frozen teacher by 0.195. The estimated change was −0.342 points, with a 95% interval from −0.854 to +0.098. In the primary group the gap moved from −0.049 to −0.112. All these students followed a five-step schedule. Stopping early on the most flattering number would change the question after seeing the answers.

### Can a student learn the lesson and still miss the test?

Seed 3019 makes that distinction concrete. On its own twelve training answers, the student of the updated teacher raised the average log probability per token of correct answers by 0.010 and lowered that of mistakes by 0.478 relative to the untuned model. Its separation between the two grew by **0.489**. The other student's separation grew by **0.011**. On the held-out test the first student trailed by 0.049 points.

Most of that training signal came from pushing down the particular mistakes the student had seen. The two students learned from different answers, so I cannot rank their abilities from the sizes of these shifts. Stronger separation on a batch can coexist with almost no change in the answers a model actually gives elsewhere.

Equal steps also leave room for different amounts of text. For seed 2268, one set of twelve completions used 6,650 tokens per step. The other used 3,043. Those two students tied at step five. I checked all 80 updates and 960 example presentations. No student sequence was truncated. Matching tokens, topics or difficulty would require a different sampling rule.

[Per-seed scores and token counts](/data/rsi/matched-seeds.csv) · [Replication seeds](/data/rsi/validation/matched-seeds.csv) · [Training exposure](/data/rsi/exposure-check.json)

## Twenty-one questions carried the entire gap

Across all eight pairs, the two students earned equal credit on **1,003 of the 1,024 questions in every run**. Of the remaining 21 questions, two only ever favored the updated teacher, eleven only ever favored the frozen teacher and eight went in both directions. Nine changed in just one pair. No question consistently favored the same teacher across all eight pairs.

| Updated student's score relative to its partner | Higher | Lower | Equal |
| --- | ---: | ---: | ---: |
| Primary | 8 | 13 | 4,075 |
| Replication | 8 | 16 | 4,072 |
| Combined | 16 | 29 | 8,147 |

These are comparisons of a seed and a question. The 8,192 cells reuse the same test. Ties mean equal credit and can include two different wrong answers. The score gap also depends on how much credit changed, particularly on DocVQA.

That concentration helps explain two seemingly different statistical answers. If I treat these exact 1,024 questions as fixed, the eight seed differences lean negative. A two-sided sign-flip check gives *p* = 0.046875 under sign symmetry. A separate seed-only *t* interval runs from −0.287 to −0.020 points. Both figures describe the combined group and the fixed test.

I also want to know how the result might change with a fresh sample of questions from those same eight benchmarks. In the paired bootstrap, a question can be drawn several times or left out entirely. With only 21 questions contributing to the difference, which questions appear matters. The combined interval then reaches +0.078 points. I use the prespecified four-seed result and its joint uncertainty for the main conclusion.

Leaving out one benchmark at a time kept the primary estimate between −0.156 and −0.072 points. The largest losses were on MathVista and AI2D, both −0.391. ScienceQA with images favored the updated source by 0.195. Each suite had just 128 items, so I treat this breakdown as a way to locate changes.

[Item stability across eight pairs](/data/rsi/pooled/stability.json) · [Primary suite scores](/data/rsi/matched-suites.csv) · [Replication suite scores](/data/rsi/validation/matched-suites.csv)

### How much can a baseline move on its own?

I ran the untouched base model before and after evaluation on each device. On one device, six answer strings changed and one score changed. On the other, eight strings changed with no change in credit. The two closing passes differed on two scored items, or 0.195 points.

That variation is large enough to matter for a result this small. Both members of each pair ran on the same device. Matching each pair to its own starting base gives gains of 0.225 points for the frozen source and 0.113 for the updated source in the primary group. Subtracting the same reference from both members leaves the teacher gap unchanged. Repeating the base cannot tell me exactly how variable the student decodes would be.

[Repeat and cross-device checks](/data/rsi/anchor-check.json)

## More puzzles passed, but a smaller share qualified

I first counted what a fixed generation budget buys. In the first 400 attempts per seed, the frozen teacher produced 51 distinct runnable puzzles on average. The updated teacher produced 89. That repeats the direction of [the 71 versus 29 pilot](#where-the-71-and-29-came-from) across a fresh set of training draws.

| Four primary seeds | Frozen | Updated | Change |
| --- | ---: | ---: | ---: |
| Attempts | 4,800 | 4,800 | 0 |
| Passed execution and output checks | 766 | 1,350 | +584 |
| Removed as duplicates | 230 | 402 | +172 |
| Distinct runnable puzzles | 536 | 948 | +412 |
| At least one correct answer in draw one | 262 | 431 | +169 |
| Both successes and failures in draw two | 86 | 137 | +51 |
| Sampled for the four students | 24 | 24 | 0 |

The extra 412 distinct puzzles split three ways. The count with zero correct answers on the first draw rose by 243. The next draw produced a uniform result, all successes or all failures, on 118 more. That leaves 51 more eligible puzzles. These are differences in counts across pools. The same generation prompt can produce two entirely different diagrams.

The updated teacher supplied more eligible groups for all four seeds. At a fixed proposal budget, the gain was **59%**, from 86 to 137. If I start counting after deduplication, the eligible share actually fell from **16.0% to 14.5%**. Most of the advantage was already there by the time I knew whether the code would run.

I would care about the first rate if I were paying to generate puzzles. The second matters when checking each new puzzle is expensive. Neither tells me whether a student learns more from its six examples.

The replication gave me a useful counterexample. Its four fitted teachers produced 1,018 distinct puzzles against 564 and supplied 152 eligible groups against 89. But at seed 5021 the count of distinct puzzles rose from 149 to 240, the number the solver could answer at least once rose from 78 to 96, and **eligible groups fell from 35 to 33**. A larger pool does not guarantee more mixed outcomes even with the solver held fixed.

## When a mixed result means a bad question

Consider a diagram that asks for the sum of the squared diagonals of a parallelogram. That is a good exercise if you know two adjacent sides. In one of the selected examples, opposite sides carried different lengths. A solver can alternate between a hit and a miss simply by choosing which labels to trust.

Another puzzle asked for the maximum of an upward-opening quadratic. The plot ended at a finite x-value. The question never said whether to use the plotted range or the entire domain. The first reading gives a number. The second has no maximum.

I asked a single AI reviewer to inspect half of the 96 selected questions. The reviewer saw the shuffled pictures and questions, with the source, program, reference and solver outputs hidden. It recorded a short answer only when it found a defensible reading. I locked the responses before running the original scorer.

| Clear enough to answer | Frozen teacher | Updated teacher |
| --- | ---: | ---: |
| Four primary seeds | 8 of 12 | 6 of 12 |
| Four replication seeds | 9 of 12 | 5 of 12 |
| Both sets together | 17 of 24 | 11 of 24 |

All **28 proposed answers** passed the scorer. The remaining 20 were abstentions. The reviewer flagged 13 ambiguous problems, four unreadable ones and three with missing information. Counting the 20 as failed labels would confuse two different questions. An abstention tells me that the reviewer couldn't recover a unique answer. It gives me no direct evidence that the stored answer was wrong.

This small audit suggests one reason a mixed solver group might be a poor teaching signal. It covers a selected sample, the reviewer can make mistakes, and even an answerable question can give away the answer in its wording. I did not drop any examples or refit a student after seeing these judgments. To test whether ambiguity matters, I would randomly assign students to equally sized original and independently repaired batches, keeping the underlying problems paired.

[Primary review counts](/data/rsi/masked-review.json) · [Replication review counts](/data/rsi/validation/masked-review.json) · [All 48 judgments in aggregate](/data/rsi/pooled/masked-review.json)

## Does the answer change when the picture changes?

A teacher that writes diagrams might help with visual reasoning without moving a broad benchmark average. I made 128 pairs of pictures across eight families. Both pictures in each pair use identical wording and choices. The correct answer switches. A model earns one point only by getting **both** right.

Try changing the number in the left circle. The six people at the intersection are a distraction. This illustration uses the same rule as one family of test questions.

<!--visual-pair-->

The untouched model got 145 of 256 individual answers right. It solved both halves of just **23 of 128 pairs**. On 99 pairs it got exactly one right. That is why I kept the paired score as a separate diagnostic.

| Both pictures correct at step five | Frozen source | Updated source | Gap (pp) | 95% interval (pp) |
| --- | ---: | ---: | ---: | ---: |
| Primary | 16.797% | 16.016% | −0.781 | −3.516 to +1.563 |
| Replication | 16.016% | 17.188% | +1.172 | −1.172 to +3.906 |
| All eight, descriptive | 16.406% | 16.602% | +0.195 | −1.855 to +2.148 |

The sign switched. In the primary runs the updated teacher's students gained five paired successes and lost nine. In the replication they gained ten and lost four. This test leaves substantial gains and losses open. It also has a narrow scope. Changing a number in a small, programmatically drawn diagram tests only one part of visual reasoning.

[Paired-picture score counts](/data/rsi/visual-patterns.json) · [Replication counts](/data/rsi/validation/visual-patterns.json)

## Where the 71 and 29 came from

In the original pilot I gave [Qwen3-VL-4B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct) two jobs. The teacher wrote a program that drew a visual puzzle and printed a question and answer. A frozen solver tried to answer using the picture and question. I wanted problems that were just hard enough to learn from.

The teacher’s first 560 attempts yielded 86 distinct runnable puzzles. The solver got at least one of six answers right on 36. I fitted a low-rank adapter to the programs for 17 puzzles with mixed results and five the solver always got right. The mixed puzzles carried three times the weight of the easy ones. The teacher took six optimizer steps. Its objective rewarded reproducing the chosen programs. It received no feedback about a future student’s test score.

I then asked the fitted and frozen teachers for 50 puzzles in each of eight categories, using the same generation seed.

| Original pilot | Frozen | Updated |
| --- | ---: | ---: |
| Code extracted | 400 | 400 |
| Execution and output checks passed | 42 | 108 |
| Removed as repeats | 13 | 37 |
| Distinct runnable puzzles | 29 | 71 |

A pass required a successful exit, a readable image within the size limits and nonempty question and answer fields. I dropped a puzzle if its lowercased question repeated, or if its category, answer and coarse image signature matched an earlier puzzle. Those checks can’t tell me whether a diagram supports a unique answer.

The updated teacher gained 66 passes and lost 24 more to duplication. That left **42 additional puzzles**. It kept a slightly smaller fraction of its passes, 65.7% against 69.0%. Five frozen and nine updated puzzles reused an earlier question’s wording. Excluding those leaves 24 and 62. That retrospective check can discard different diagrams with the same question and miss paraphrases.

### The second draw changed which problems survived

I drew six answers per puzzle from the frozen solver at temperature 0.6.

| Correct answers out of six | Frozen | Updated |
| --- | ---: | ---: |
| None | 22 | 44 |
| One through five | 4 | 8 |
| All six | 3 | 19 |

Of the 42 extra puzzles, the count the solver always missed rose by 22 and the count it always solved rose by 16. That left a net increase of four mixed groups. These are differences between pools. Two puzzles in the same prompt position can ask entirely different questions.

Every puzzle with at least one successful answer advanced. This left 7 and 27 puzzles. I took six fresh samples at temperature 0.8. A group qualified for training only if the **second** draw contained both a correct answer and a mistake.

The updated teacher went from eight mixed groups to nine. Matching puzzle IDs revealed that six stayed mixed, two dropped out and three entered. Each entrant moved from six correct answers to five. In the frozen pool the same four groups stayed mixed. With independent draws and success probability *p*, the chance of a mixed group is 1 − *p*⁶ − (1 − *p*)⁶. Even at 90% accuracy that’s about 47%. The two temperatures here make this an illustration of sampling variability.

I ended up with nine qualifying groups in five categories versus four in two. That’s **12.7 versus 13.8 groups per 100 distinct runnable puzzles**. Excluding earlier question texts leaves six groups versus three. I did not retrain on this subset.

### How a tie produced a negative score

In this first experiment I kept up to two distinct correct completions and one incorrect completion per eligible group. The frozen teacher supplied seven positives and four negatives. The updated teacher supplied 17 and nine. I evaluated the two final student adapters on the same 400 items in each of eight benchmarks. The 150 development IDs in each suite were disjoint from its test IDs.

The updated teacher’s student beat the untuned model by 0.78 percentage points. The frozen teacher’s student beat it by 0.82. Switch the comparison to see why the choice of baseline matters.

<!--figure-->

The updated teacher’s student scored **79.087%**, compared with **79.123%** for the frozen teacher’s student. The difference was **−0.036 percentage points**. The original 95% interval ran from −0.817 to +0.746 points over 5,000 bootstrap draws of paired items within each suite. With just one fit per arm, this interval captures item variation only.

Across 3,200 answers the updated teacher’s student won 82, lost 82 and tied 3,036. The seven binary-scored suites contributed 80 wins and 81 losses. DocVQA gave partial credit. Two gains in normalized edit similarity added 0.0242 score units together. One loss cost 0.1667. That left a net loss of 1.1425 score units.

On AI2D the student gained 16 answers and lost 26. On MMBench it gained 12 and lost four. When I left out one suite at a time, the mean difference ranged from −0.327 points without MMBench to +0.316 without AI2D. I kept all eight in the main result.

### Why the older comparison couldn’t settle the question

Two passes over 11 and 26 examples gave 22 and 52 presentations. With one optimizer step per 12 examples, rounding up gave **two updates versus five**. The last batches held ten and four examples. Both runs began at 0.000012, but at update two their scheduled learning rates were already **0.00000660** and **0.00001097**. The second checkpoint of the longer run would still have a different history.

An earlier plan to subsample the larger pool required eight frozen groups. I had four, so it never ran. A comparison with 400 handmade tasks gave the student 299 examples and 50 updates. A second round reached 78.901%, but inherited the previous student and changed the seed, learning rate and update constraint. Those comparisons leave the teacher’s contribution unresolved. The proposed experiment in the December 29 revision of this note became the five-step study above.

The [pilot selection table](/data/rsi/teacher-funnel.csv) follows the groups through both draws. The [pilot scores](/data/rsi/teacher.json) give the suite totals on a zero-to-one scale. The original runs used rank-32 adapters and the signed objective described in the [methods appendix](/data/rsi/matched-methods.md). The updated teacher’s student saved a direction for the next round. Its initial direction bank was empty and the run recorded zero projection removed.

## A better target for the next teacher

I would give the teacher credit for what happens to a fresh student on **another example of the same skill**. Suppose a program asks for the number of people who belong to exactly one of two clubs. I can generate a second diagram with different counts and a verified answer. The student trains on the first. Its improvement on the second is a candidate teaching signal. A third, sealed set would measure whether optimizing that signal generalizes to new layouts.

There are two reasons to keep those sets separate. [Sundaram and colleagues, Section 5.2](https://arxiv.org/pdf/2601.18778v3#page=9) tested new students with 128 questions sampled from each teacher, mixed with real math problems. Their trained teacher produced more consistent results on MATH, while the curves overlapped more on OlympiadBench. A teacher can become more reliable on the distribution that supplies its reward.

A second risk is overspecialization. At the same 150-step checkpoint, [Enigmata, Section 5.4](https://arxiv.org/pdf/2505.19914#page=8) found that adding more puzzle data improved performance on related puzzles. At higher doses, performance on other tasks slipped. I would measure both outcomes before deciding how much of a curriculum to replace.

One open question needs a small factorial experiment. Cross the source of the puzzles with the number of updates while holding the number of distinct puzzles fixed. Give the shorter run its own schedule, or use one fixed learning rate for both durations. That would estimate whether the source advantage changes with training time. The current step-two checkpoint records a point on a five-step schedule. It cannot tell me what a separate two-step training policy would do.

I ran a separate [four-generation succession experiment](/notes/rsi-generations/) to test the recursion directly. I let each student write the next round of puzzles and compared that policy with two controls. One resets the teacher to the base model. The other keeps the first fitted teacher. All three start each new student from the same base.

## Reproduce the comparison

To check the central estimate, download the [analysis script](/data/rsi/paired.py) and [joint score counts](/data/rsi/matched-patterns.json) into one folder. With NumPy installed, run `python3 -B paired.py matched-patterns.json`. Look for `step5` under `comparisons`. Repeating the calculation with the [replication file](/data/rsi/validation/matched-patterns.json) gives the second row of the table. The [combined file](/data/rsi/pooled/matched-patterns.json) reuses both groups.

To reproduce the count of 21 affected questions, run [stability.py](/data/rsi/stability.py) with the combined file and `paired.py` alongside it. The counts preserve which scores co-occurred, without identifying an item. An item with zero difference in every pair contributes to `no_change` even when both students got the question wrong.

I checked the original responses against the scoring functions, then restored the saved observations and regenerated the tables in a clean working directory. All 23 exported files matched, comparing JSON values and CSV bytes. That check repeats scoring and analysis. A new training run would also have to regenerate the teacher programs, solver draws and student weights.

[Primary tables](/data/rsi/matched.json) · [Replication tables](/data/rsi/validation/matched.json) · [Combined tables](/data/rsi/pooled/matched.json) · [Loss, data splits and execution details](/data/rsi/matched-methods.md)
