---
title: "Can Students Teach Stronger Successors?"
description: "I let each student teach the next. Across 12 seeds, the mean score peaked in generation two. By generation four it was within 0.03 percentage points of both controls."
topic: "RSI"
tags: ["recursive self-improvement", "teacher succession", "Qwen3-VL", "LoRA", "multimodal reasoning", "paired bootstrap", "curriculum learning"]
date: 2026-12-30
order: 5
draft: false
dataFigure: "rsi"
---

A student learns to **answer** questions about diagrams. I then ask that student to **write** the next set of exercises. Will its successor learn more? And can that advantage grow with each handoff?

The first handoff looked promising. On 1,024 held-out questions, the mean score rose from 76.500% to 76.623%. It then fell to 76.580% and **76.526%**. Across twelve training seeds, no student lineage improved at all three handoffs.

By the fourth generation the succession students were 0.024 percentage points ahead of students taught by the first trained teacher and 0.019 points behind students taught by the untuned model. Both gaps were small enough to change sign when I left out one seed. **I found no reliable evidence of compounding improvement in this loop.**

[One-page brief](/rsi-generations.pdf) · [Four generations](#generations) · [Budget checks](#what-happens-when-a-teacher-runs-short) · [Picture pairs](#pair-responses) · [Reproduce](#check-my-numbers)

## The handoff

In [a pilot](/notes/rsi-teacher/), a fitted teacher wrote 71 distinct runnable programs in 400 attempts. The frozen teacher wrote 29. When I matched the students' training budgets across eight new pairs, the student of the fitted teacher won once. I wanted to know what would happen if students could change the next round of training.

I used [Qwen3-VL-4B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct) for three roles. A teacher wrote programs that drew diagrams and computed their answers. A frozen solver tried to answer each question. A fresh student trained on six puzzles, with one passing and one failing answer per puzzle. I varied who got to write the programs.

| Policy | Who writes the exercises? |
| --- | --- |
| Reset | The untuned model in every generation |
| Fixed | The same first fitted teacher in every generation |
| Succession | The first teacher in G1, then the last student |

The first handoff happens in G2. I load the **exact final adapter of the G1 student** into the model that writes the next set of programs. I give the G2 student fresh base weights and a fresh optimizer. In G3 the G2 student writes the exercises. In G4 the G3 student does. The only way one generation can help the next is through the exercises it supplies. I never choose among earlier checkpoints. Even the fixed teacher draws fresh exercises, which lets me separate replacing the teacher from drawing another batch.

Fixed and succession share one G1 student per seed. Counting both lines as independent trials at G1 would double the same observation. That leaves eleven distinct student slots per seed and **132 in total**. I checked the source of all 36 handoffs. Every successor teacher used the previous student's fifth and final update.

<!--figure-->

## What would persuade me?

I wanted the fourth student to beat both controls and its own first generation on exactly the same questions. I also wanted evidence that the succession score improved over time and that its lead over each control grew. A late win alone could be a lucky draw.

The primary panel contains 1,024 questions from eight public benchmarks. I average the eight suite scores with equal weight and report the result on a 0–100 scale. Some questions allow partial credit. I reused the items from my earlier five-update study with new training seeds. The test answers never entered training or teacher selection.

| Endpoint | Gap (pp) | 95% interval | W / T / L |
| --- | ---: | ---: | ---: |
| G4 vs. fixed | +0.024 | −0.195 to +0.252 | 5 / 2 / 5 |
| G4 vs. reset | −0.019 | −0.252 to +0.179 | 5 / 1 / 6 |
| G4 vs. own G1 | +0.026 | −0.192 to +0.252 | 7 / 1 / 4 |

| Trend | pp per generation | 95% interval | W / T / L |
| --- | ---: | ---: | ---: |
| Lead over fixed | −0.009 | −0.092 to +0.070 | 5 / 0 / 7 |
| Lead over reset | −0.017 | −0.128 to +0.090 | 5 / 1 / 6 |
| Succession score | +0.003 | −0.066 to +0.073 | 8 / 0 / 4 |

Positive values favor succession. W, T and L count seeds with a positive, zero or negative difference. For each trend I fitted one straight line across G1 through G4. The intervals come from 20,000 paired resamples of whole seed histories and questions within each suite. Resampling the questions once per draw preserves the fact that every student answered the same questions.

Before fitting the teachers, I required the lower ends of all six intervals to exceed zero. I also set a practical threshold of 0.5 percentage points (pp) for each of the three endpoint lower bounds. **All six intervals crossed zero.** Even the upper ends of the three endpoint intervals fell below 0.5 pp. The data leave room for small advantages and small losses. The intervals are pointwise, and the rule was deliberately demanding.

The comparison to the original model tells a different story. Eleven of the twelve G4 succession students beat the untuned base on this panel. Their average gain was +0.196 pp (95% interval −0.146 to +0.577). But reset students also trained, and ten of them beat the base. Their mean gain was +0.216 pp (−0.057 to +0.553). The difference between fixed and reset was −0.044 pp (−0.309 to +0.195). Beating the starting model is a weaker test than beating a student trained under the same budget.

## Could a one-time change look recursive?

A single jump at G2 followed by two flat generations gives a positive slope. The fitted slope equals 30% of that one jump per generation because the first score has a weight of −0.3. I looked separately at the two handoffs that came **after** the initial switch from a program writer to a problem solver.

The first handoff gained +0.122 pp (95% interval −0.114 to +0.391). The next two changes were −0.043 and −0.054 pp. Between G2 and G4 the succession score changed by **−0.096 pp (−0.332 to +0.115)**. The change in its lead over fixed was −0.104 pp (−0.456 to +0.232). Against reset it was −0.210 pp (−0.602 to +0.108).

The individual runs make the point more sharply. Seed 13001 gained nearly half a point in G2. It gave back most of that gain in G3. Seed 11003 went the other way, losing ground in G2 and recovering in both later generations. Neither trajectory describes every run. The number of seeds improving at each handoff was six, five and five. I use these paths to interpret the result and keep the original decision rule fixed.

## Did the teacher change the work?

Every policy had 1,200 program attempts per seed per generation. I screened at most 96 distinct runnable puzzles. For each screened puzzle I drew two groups of six answers from the frozen solver. A candidate needed a passing response in the first group and a mixture of successes and failures in the second. A puzzle that meets that rule can still have an ambiguous diagram or a bad answer key.

G1 shows how a supply advantage can shrink. Each teacher had 14,400 attempts across twelve seeds. The fitted teacher produced 2,649 distinct runnable puzzles, against 1,633 for reset. That is a 62.2% increase. Both groups screened 1,152. The fitted teacher supplied 177 eligible puzzles and reset supplied 161. Each group used 72. The screening cap fixed how many candidates could advance. It left room for a change in the **kind** of puzzles the student saw.

These are totals **after G1**, when the three policies first differ. Each row starts from 43,200 attempts across 36 student slots.

| Teacher | Runnable¹ | Screened | Eligible | Used |
| --- | ---: | ---: | ---: | ---: |
| Reset | 5,005 | 3,456 | 491 | 210 |
| Fixed | 8,110 | 3,456 | 523 | 216 |
| Succession | 4,291 | 3,447 | 490 | 216 |

¹ After removing duplicate questions and repeated image signatures under the same theme and answer.

The fixed teacher produced nearly twice as many runnable puzzles as succession. Yet both supplied **216 training puzzles**, and the particular exercises changed. With prompts and sampling seeds paired by position, fixed and succession generated identical text only 80 times in 43,200 attempts. Both passed their duplicate filters at 1,392 shared positions. Among the selected exercises, no succession puzzle matched either control on both normalized wording and exact pixels within the same seed and round.

These observations narrow the explanation. The teacher switch reached the training data. The cap on screening and the six-puzzle limit absorbed most of the difference in supply. Whether a particular exercise was a better lesson remains an open question.

### How tightly did I match computation?

Each student with six eligible puzzles took five AdamW updates, replaying the same six passing and six failing completions in each update. I reset the initial adapter to the same values within a comparison. I kept the final update in every run. 131 of the 132 slots supplied six eligible puzzles. If a pool fell short, I kept the untrained model as that policy's outcome. I did not draw extra puzzles or replace a seed.

The three policies had the same screening count and all five updates in **45 of 48** seed–generation comparisons. In the table, each cell lists **reset / fixed / succession** across all twelve seeds. Fixed and succession share the G1 work. The last column includes the programs and solver responses, in millions of generated tokens.

| Round | Puzzles screened | Updates | Generated (M) |
| --- | ---: | ---: | ---: |
| G1 | 1,152 / 1,152 / 1,152 | 60 / 60 / 60 | 16.94 / 16.57 / 16.57 |
| G2 | 1,152 / 1,152 / 1,152 | 55 / 60 / 60 | 16.61 / 16.88 / 16.78 |
| G3 | 1,152 / 1,152 / 1,146 | 60 / 60 / 60 | 16.84 / 16.64 / 16.62 |
| G4 | 1,152 / 1,152 / 1,149 | 60 / 60 / 60 | 16.84 / 16.71 / 16.79 |

The next table separates the two sources of generated tokens over G2–G4 and adds the student completion tokens used in the loss. The last column counts repeated presentations and excludes prompts. All three columns are in millions. Fitting the initial teachers cost another 6,720 proposals and 36 optimizer updates.

| Teacher | Program output | Solver output | Student loss |
| --- | ---: | ---: | ---: |
| Reset | 39.39 | 10.89 | 0.68 |
| Fixed | 39.07 | 11.16 | 0.60 |
| Succession | 39.31 | 10.89 | 0.70 |

The generation limit was reached by 77,098 of 158,400 student-stage proposals and 16,521 of 151,956 solver answers. All selected student examples fit inside the training sequence limit. Matching the number of updates controls one important source of variation. Variable sequence lengths still change the amount of computation.

I trained the student to raise the log probability of a passing answer and lower it for a failing answer, with a penalty for moving too far from the base. On the examples used for training, all 131 fitted students shifted the margin toward the passing answer. The median shift was 0.1828 natural log units per token. The training objective measures fit to the six exercises. None of the five updates gave the student feedback about how its successor would do.

### What happens when a teacher runs short?

At seed 21013 in G2, reset supplied 135 distinct runnable puzzles. Of the 96 screened, 46 passed at least once on the first draw. Only **five** satisfied both requirements. That student stayed at the base weights. This was the only missed fit.

The reset policy starts anew every round. The G2 shortfall therefore had no path into the G3 teacher. Changing just that G2 score can affect one of the six primary statistics, the slope against reset. Removing an entire seed also removes all its other results.

Two succession teachers also ran short of the **screening** budget. Seed 14011 in G3 produced 90 distinct puzzles and seed 19001 in G4 produced 93. Of those, 12 and 17 qualified. Both students completed their five updates.

I repeated the calculations on the **11 seeds** where every student trained. Then I kept only the **9 seeds** where every teacher also had 96 puzzles to screen in every student round. Each cell in the last two columns gives the estimate and its 95% interval. The last three rows are in points per generation.

| Contrast | All 12 | Five steps (11) | Five steps and 96 screened (9) |
| --- | ---: | ---: | ---: |
| G4 vs. fixed | +0.024 | −0.009 (−0.231 to +0.213) | −0.076 (−0.326 to +0.152) |
| G4 vs. reset | −0.019 | −0.012 (−0.257 to +0.195) | +0.012 (−0.250 to +0.250) |
| G4 vs. own G1 | +0.026 | +0.019 (−0.204 to +0.249) | +0.002 (−0.260 to +0.260) |
| Slope vs. fixed | −0.009 | −0.017 (−0.107 to +0.064) | −0.035 (−0.138 to +0.051) |
| Slope vs. reset | −0.017 | −0.019 (−0.137 to +0.093) | −0.005 (−0.137 to +0.116) |
| Own slope | +0.003 | 0.000 (−0.072 to +0.072) | −0.002 (−0.088 to +0.080) |

The small lead over fixed changes sign in both subsets. With equal screening counts as well as equal updates, the estimated G4 gain over G1 is +0.002 pp. Every interval in the table contains zero.

I planned the full-training check before the run. I added its conditional intervals and the stricter screening check after seeing the training records, before reading test scores. The teacher affects which runs qualify, so neither subset can tell us how a missing student would have performed. The decision uses all twelve seeds.

## A separate test on new diagrams

I built four forms of 128 pairs each. In a pair, I kept the question and answer options fixed and changed one quantity in the diagram so the correct option flipped. The model earned credit only for getting **both** right. Repeating the same choice gets one picture right and earns zero for the pair. This design follows the complementary-image idea in [Goyal and colleagues’ work on VQA](https://arxiv.org/abs/1612.00837).

Each generation had a different form. A change in difficulty can look like a change in ability. I therefore evaluated the first and last students on **all 512 pairs**, using their original answers whenever a checkpoint had already seen that form. The 60 distinct endpoint slots include the shared G1 students only once.

| Both correct | G1 | G4 |
| --- | ---: | ---: |
| Reset | 14.648% | 14.925% |
| Fixed | 14.811% | 14.681% |
| Succession | 14.811% | 14.844% |

| Endpoint | Gap (pp) | 95% interval | W / T / L |
| --- | ---: | ---: | ---: |
| G4 vs. fixed | +0.163 | −0.439 to +0.798 | 7 / 1 / 4 |
| G4 vs. reset | −0.081 | −0.716 to +0.553 | 5 / 2 / 5 |
| G4 vs. own G1 | +0.033 | −0.586 to +0.651 | 5 / 1 / 6 |

I resampled whole pairs within each family and form. The G4 gap against fixed was +0.142 pp (95% interval −0.515 to +0.817) among the eleven fully trained seeds and +0.130 pp (−0.586 to +0.846) among the nine with the full screening budget. These pictures share task families with training. They measure a narrower skill than the eight-suite panel.

### Why were so few pairs right?

I looked at the answer choices after seeing the low pair scores. The G4 succession students got **6,963 of 12,288 individual pictures right**. Yet when I put the two answers back together, they chose the same letter on 5,114 of 6,144 pairs. Those responses earned a point on exactly one picture every time.

<!--pair-change-->

On the 1,005 pairs where the model changed from one valid letter to the other, it got both right 912 times and both wrong 93 times. The remaining 25 pairs contained at least one invalid choice. Conditional accuracy of 90.75% can sound impressive until you look at the denominator. It covers only the pairs where the model gave two different valid answers.

Try **Object counts** and **Set regions** above. In object counting, all 208 valid changes went in the right direction. On set diagrams, only 40 of 88 did. The first case suggests a failure to change often enough. In the second, even the direction of the change is unreliable. Repeating a choice alone cannot tell us whether the model missed the visual difference, misread the question or failed to use the information.

The first-generation student already repeated its choice on 5,109 pairs. Three handoffs later, the number of pairs answered completely correctly went from 910 to 912. All of these are paired responses across twelve runs of the same 512 questions. I added this error analysis after the primary evaluation. It does not alter the decision.

## How much do the results move?

For G4 succession versus fixed, the students received identical scores on **1,006 of 1,024 questions in every seed**. Of the remaining eighteen questions, four changed only in succession's favor, four only against it and ten in both directions. Across all 12,288 seed–question comparisons I counted 29 gains and 26 losses. A difference in mean score can hide how few questions drive it.

I also dropped one training seed or one benchmark at a time. These are **ranges of estimates**, in percentage points, after each omission. They are distinct from uncertainty intervals.

| Comparison | Omit one seed | Omit one suite |
| --- | ---: | ---: |
| G4 vs. fixed | −0.018 to +0.071 | −0.009 to +0.047 |
| G4 vs. reset | −0.040 to +0.023 | −0.050 to +0.015 |
| G4 vs. own G1 | +0.001 to +0.081 | −0.008 to +0.057 |

I rescored all 258,048 evaluation responses from the stored answers. I retained 3,597 responses that reached the length limit. The scorer extracted a nonempty answer every time, sometimes using its fallback rules. None of the selected exercises duplicated an evaluation image exactly or matched a normalized question. These checks cannot detect every paraphrase or prior exposure during pretraining.

I also scored the G4 checkpoints a second time, reversing the order of the students. **83 of 36,864 scores changed with the same weights.** The mean gap against fixed was still +0.024 pp. The gap against reset became 0.000 pp. I kept the first pass for every primary estimate.

The stable mean against fixed hides a second source of uncertainty. Of the 55 seed–question combinations where succession and fixed differed on the first pass, only 37 differed again, and three of those reversed direction. I checked this overlap after seeing the means. Two passes cannot isolate the source of execution variability. They do show why I would hesitate to attribute a particular answer change to the teacher.

## What I would change in the loop

[STaR](https://arxiv.org/abs/2203.14465) repeatedly trains on reasoning that leads to correct answers. [Absolute Zero](https://arxiv.org/abs/2505.03335) links proposing and solving through execution feedback. My intervention asks a narrower question. Does a model trained only to solve become a better source of exercises for a fresh learner? The switch from solving to teaching matters because the objective at one generation never evaluates the next.

[Chen, Zhu and Zheng](https://arxiv.org/abs/2610.27610) draw a useful distinction between a better final system and a better procedure for making it. Starting each student from the same weights lets me compare the curricula under a common update budget. The teacher can affect difficulty, topic mix, label quality and answer length all at once. The comparisons above cannot identify which of those effects caused a score difference.

My next experiment would separate *solving practice* from *teaching practice*. I would give two teachers the same pool of proposed puzzles. One would select exercises using its own success on them. The other would use the change in a fresh student's score on a separate development set after studying those exercises. Both would spend the same budget on trial students, even when their scores were hidden from the selector. I would reserve a new test panel until all handoffs were complete. That design directly tests whether feedback about a student's progress makes the next teacher more useful.

This run covers one model family, six exercises per student and three handoffs. It cannot settle the question for larger updates or for loops that carry optimizer state across rounds. I keep [self-evolution in open environments](/research/#self-evolution) separate. That work asks how an agent adapts when the world changes. Here the task and feedback rules stay fixed.

## Check my numbers

The [methods appendix](/data/rsi/generation-methods.md) records the model revision, selection rules, loss, training schedule, test split, pre-fit design changes and the shared G1 column. The [run ledger](/data/rsi/generations.csv) lists the 12 initial teachers and 132 student slots. Download the [score counts](/data/rsi/generation-counts.json) and [Python script](/data/rsi/replay_generations.py) together. With NumPy installed, run the following command.

```sh
python3 -B replay_generations.py generation-counts.json
```

The script reconstructs the scores and intervals from patterns of matched outcomes. The methods appendix also contains the answer-change counts, including invalid pairs, and the procedure for checking repeat-pass overlap. The replay does not train models or recover individual answers. I used AI tools to implement the comparison, check the calculations and draft this report. I have kept individual test items, generated answers and weights out of the release.
