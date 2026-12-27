---
title: "Does It Matter Which Failure an Agent Sees?"
description: "I gave two models four chances to tune a queue. In one condition I swapped the labels on their feedback. The correctly labeled arm had 2,058 fewer misses on the fresh simulated traffic."
topic: "Evaluation"
tags: ["self-improvement", "feedback", "public experiment", "inference"]
date: 2026-12-27
draft: false
order: 5
---

Suppose a scheduler misses 120 deadlines in queue A and 20 in queue B. I tell the agent it missed 20 in A and 120 in B. It can still tell whether its last change reduced the total. Will it make a different choice next time?

I ran a four-queue version of this experiment with two language models. On new simulated traffic the policies chosen with correct labels missed **6,483** deadlines. The ones chosen with shuffled labels missed **8,541**. The correctly labeled arm had 2,058 fewer misses on the fresh simulated traffic. The paired difference, shuffled minus correct, was **+11.17 percentage points** over 18,432 matched model–job evaluations per arm.

[Protocol](/experiments/feedback-transfer-v2/plan.json) · [Numerical proposals](/experiments/feedback-transfer-v2/proposals.json) · [Results](/experiments/feedback-transfer-v2/results.json)

## A reward can point in the wrong direction

I started with an [example where a program gets better without ever reading its feedback](/notes/feedback-control/). Then I read [Dong and colleagues’ preprint on learning from failures](https://arxiv.org/abs/2612.37318v1). Their work prompted a narrower question. What extra value does an agent get from knowing *which* part failed, given that it already gets the total score?

I chose batching because a plausible fix can hurt one traffic pattern and help another. Count one tick as one simulated millisecond. Consider two jobs arriving at times 0 and 1. Each takes one unit of work. A batch costs two milliseconds to start, plus its size times the largest job in it. Both jobs have to finish by time 5.

Launch immediately and they finish at 3 and 6. Wait one millisecond, put both in the same batch and they finish together at 5. Now consider a lone job due at 3. Waiting the same millisecond makes it late.

## What I showed each model

I generated six worlds. Each contained four kinds of traffic, including bursts and mixtures of short and long jobs. I drew a display order for each world and used it for both models and both arms. A proposal specified a maximum wait and a batch size limit for each scene, eight integers in all. The server takes jobs in arrival order. It launches when idle and either the oldest job’s wait expires or the batch is full. A job misses its deadline only if its batch finishes strictly after it is due.

Each search began with a wait of 4 simulated milliseconds and a cap of 4 jobs. The model saw its own settings and four late counts for every previous trial. One arm saw the counts in the correct order. In the other I applied a fixed cycle of length four, so every count came from a different scene. I omitted the mapping from the proposal prompts.

Shuffling preserves the total **for a given policy**. Equal counts can also make a swap invisible. The searches can propose different policies after the first observation, so later totals may differ. A model might infer part of the mapping by changing one setting at a time.

I reserved four proposal slots per model, arm and world after the baseline. I randomized the order of the four model–arm combinations each round. Each request started with the common task and that search’s development history. The fourth proposal went directly to selection. The program chose the policy with the fewest development misses, including the starting point, breaking ties in favor of the earliest trial.

A failed or interrupted slot consumed its budget and repeated the previous policy. **1 of 96** slots used that rule. I required at least **22 valid responses out of 24** in each model–arm combination before scoring fresh traffic. A valid response could repeat an earlier policy.

## The twelve comparisons

I froze all choices before scoring the fresh and shifted streams. In each world, four scenes of 384 jobs each give 1,536 paired jobs per model. The two model columns show **shuffled misses minus correct misses**, in jobs. The final column divides the sum by 3,072 and expresses the difference in percentage points. Positive favors correct feedback.

| World | DeepSeek | GLM | Points |
| --- | ---: | ---: | ---: |
| 1 | +88 | +174 | +8.53 |
| 2 | +311 | +226 | +17.48 |
| 3 | +211 | +40 | +8.17 |
| 4 | +77 | +381 | +14.91 |
| 5 | +336 | +53 | +12.66 |
| 6 | +68 | +93 | +5.24 |

**DeepSeek** returned 24 valid proposals out of 24 with correct labels and 24 out of 24 with shuffled labels. On fresh traffic the correctly labeled arm recorded fewer misses in 6 worlds, more in 0 and the same number in 0. The paired difference was +11.84 percentage points.

**GLM** returned 23 valid proposals out of 24 with correct labels and 24 out of 24 with shuffled labels. On fresh traffic the correctly labeled arm recorded fewer misses in 6 worlds, more in 0 and the same number in 0. The paired difference was +10.49 percentage points.

Averaged across models within each world, the correctly labeled arm had fewer misses in 6 of six worlds, more in 0 and the same number in 0. The two models faced the same job streams. That gives 9,216 distinct job positions on fresh traffic and only six world seeds.

This is a descriptive pilot. I observed one search per model, arm and world. Variation between calls can affect the comparison, and the two models share the same worlds. I did no significance test.

## Would simple probes have sufficed?

I kept the original policy as a control. Uniform search tried four preset wait and cap pairs, applying each to every scene. Random search drew four joint policies with replacement. Both included the starting point and used the same selection rule as the agents. The full grid had a larger budget. Since the queues run separately, I could try all 64 settings in each scene and combine the four best development choices. Grid ties went to the smallest wait and then the smallest cap.

The first six rows give **miss rates**. Lower is better. Fresh traffic uses new draws from the same four families. Shifted traffic uses separate draws with changed arrival patterns. Each non-model strategy uses 9,216 jobs per column. Each model arm averages two evaluations of those same jobs. The final row gives the difference in percentage points, calculated before rounding.

| Search | Dev | Fresh | Shifted |
| --- | ---: | ---: | ---: |
| Start | 48.18% | 53.44% | 52.40% |
| Uniform | 32.80% | 36.00% | 34.02% |
| Random | 43.13% | 46.85% | 46.22% |
| Correct | 30.94% | 35.17% | 39.07% |
| Shuffled | 42.73% | 46.34% | 44.91% |
| Full grid | 24.49% | 27.93% | 33.55% |
| Shuffled − Correct (pp) | +11.79 | +11.17 | +5.83 |

The correctly labeled arm’s fresh miss rate was 18.27 percentage points below the starting policy’s rate. On fresh traffic the uniform and random controls’ rates minus the correctly labeled rate were +0.83 and +11.68 percentage points respectively. The paired comparison on fresh traffic was the primary question. The shifted column is a separate stress test.

I would keep the four preset probes in my next experiment. The correctly labeled searches beat them by 0.83 percentage points on fresh traffic, then lost to them by 5.06 points after the shift. Shuffling the labels tests whether the agent used information in the feedback. The preset probes answer a different question. Would I have done as well with four simple guesses and no model calls?

## One failed attempt and a way to replay the next

In an earlier attempt I set a ceiling of 4,096 output tokens. Of 12 reserved slots, three returned valid proposals, eight responses were truncated and one slot was interrupted. One model–arm combination could no longer reach 22 valid responses out of 24. I stopped before evaluating fresh or shifted traffic and checked response formats on a separate fixture.

For the scored version I used six new seeds, asked for a quick exploratory move and allowed 24,576 output tokens per call. The services reported `deepseek-v4.1-flash` and `glm-5.2`. Equal slot counts and token limits do not guarantee equal computation. I trained no weights and tested no persistent memory.

Download the [queue simulator](/examples/queue_world.py), [selection and scoring code](/examples/feedback_transfer.py) and [recorded actions](/experiments/feedback-transfer-v2/proposals.json) into one directory. Run with Python 3.12. The two commands use an event-driven simulator and a separate clock that advances one tick at a time.

```sh
python feedback_transfer.py proposals.json --method event > event.json
python feedback_transfer.py proposals.json --method reference > reference.json
diff event.json reference.json
```

Both produced the same selections, paired counts and aggregate results. Before release I also compared the two simulators on every development grid cell, including settings that never won. The simulators share the workload generator. The recorded actions let you reproduce the scores. A new call to the services could produce different actions. No hardware or user traffic was measured.

I used language models for the proposals, code assistance and editorial review. The same model families reviewed the report in separate contexts. That overlap limits the independence of the reviews. The next question I would test is whether a frozen policy transfers to a new workload family.
