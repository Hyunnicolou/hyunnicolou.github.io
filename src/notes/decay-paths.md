---
title: "Better Turns, Fewer Perfect Runs"
description: "The same questions appeared at every turn. Current accuracy rose from 46.9% to 63.3%, while only 19 of 512 paths finished without an error."
topic: "Agents"
tags: ["decision decay","research methods","agent reliability","conditional survival","multi-turn","trajectory","LLM evaluation","selection"]
date: 2026-12-29
order: 3
draft: false
dataFigure: "decayNote"
---

My model got 240 of 512 questions right on turn one. By turn eight it got 324 right. Only 19 paths made it through all eight turns without a mistake.

Those numbers describe the same frozen controller answering the same set of questions. To understand why the curves diverge, I had to keep running the controller after a wrong answer.

## Hold the question mix fixed

The [two-decision replay](/notes/decay-replay/) used up to four scripted acknowledgements. That adds context but gives the controller no new decisions to make. I added an exploratory test with eight real choices per path.

I drew 32 new sets of eight parcel-count pairs. None came from the first experiment. Within a set I put the questions in a circle, with four changes in the correct depot around the eight edges. I started the conversation at each possible point, then repeated all eight rotations with depot labels swapped. Half the sets asked for the smaller count and half for the larger.

That gives 32 × 8 × 2 = 512 paths. Every question appears exactly once in each position within a rotation family. Half the paths face a change at each transition. A fresh prompt sees the same collection of requests on every turn.

<div data-figure></div>

I used Qwen2.5 1.5B Instruct, the same constrained A/B policy, and three ways of rendering the past. In the first, each earlier assistant reply is the controller’s own choice. In the second, the earlier user requests remain and each earlier reply becomes X. In the last, the controller sees just the system instruction and current question. The task state is exogenous. A wrong action cannot damage a future depot or alter its counts.

## Three denominators at turn eight

In the run with the controller’s own history, there were **324 correct answers out of 512 current requests**. Among the 193 paths that had just made a mistake, 120 answered the next question correctly. Meanwhile 115 of the 319 paths that had been right on turn seven got the next one wrong. The net increase was five.

Only 28 paths entered turn eight with a perfect record. Of those, 19 survived, giving a conditional success rate of 19/28, or 67.9%. The all-turn success rate was 19/512, or 3.71%. A recovery can help the first metric while doing nothing for the last one.

| Turn | Correct on this turn | Perfect through this turn | Perfect on entry |
| ---: | ---: | ---: | ---: |
| 1 | 240 | 240 | 512 |
| 2 | 303 | 144 | 240 |
| 3 | 316 | 108 | 144 |
| 4 | 312 | 76 | 108 |
| 5 | 310 | 54 | 76 |
| 6 | 314 | 40 | 54 |
| 7 | 319 | 28 | 40 |
| 8 | 324 | 19 | 28 |

The final-minus-first change in current accuracy was +16.41 percentage points. Its 95% interval was +12.11 to +20.70, using 4,000 bootstrap draws of the 32 whole sets. The final perfect-path rate had an interval of 1.76% to 5.86%. The 512 paths share questions, so I kept their rotations and mirrors together.

Most of the rise happened between the first two turns. A longer successful history might just change which letter the model prefers. Nothing here demonstrates a learned skill or a general benefit from more turns.

## A control with exactly flat accuracy

Starting fresh gave **240 correct answers on every turn**. It had to, since the inputs were identical up to permutation and I reused the same deterministic decision for an identical prompt. The number of perfect paths still fell from 240 to 114, 46, 14, 2 and then zero. No one remained at risk on turns seven or eight. The conditional success rate there is undefined.

Let Cₜ mean a correct action at turn t. The chain rule gives

```text
P(C₁, …, Cₜ) = ∏ⱼ P(Cⱼ | C₁, …, Cⱼ₋₁)
```

If each conditional probability is 0.98, about 36.4% of paths are perfect after 50 decisions. No independence assumption is needed for that statement. Replacing those conditional probabilities with marginal accuracies would require more assumptions. The rotation example makes that distinction concrete. Each turn can have exactly the same accuracy while every path eventually fails.

[Sinha and colleagues](https://arxiv.org/pdf/2509.09677#page=7) separate planning from execution and probe how an imposed earlier error changes later execution. Their tests show why self-conditioning deserves a direct intervention. [Peng and colleagues](https://arxiv.org/pdf/2607.27283#page=4) propose measuring what long tasks add beyond matched short stages. The gap can locate a problem without establishing its cause. My rotations balance the current question, leaving the preceding context, the answer format and the composition of survivors free to vary.

## When masking changes the response format

On the last turn I replaced only the seventh answer with X and kept the preceding six actual replies intact. This repaired 76 decisions and damaged 89. The net difference was −2.54 points, with a 95% interval from −7.03 to +1.56. Replacing all seven earlier answers repaired 96 and damaged 137, a difference of −8.01 points [−13.87, −2.15]. Those two contrasts are paired against the same reference. Comparing their intervals by eye would be a poor test of their difference.

The most important diagnostic came before enforcing the A/B constraint. The unrestricted top token was A or B on all 512 own-history prompts at turn eight and only **21 of 512** fully masked prompts. Under that mask I can report 283 correct constrained choices. I cannot claim 283 successful unconstrained replies. Repeated X messages may have taught the model a different response convention inside the context.

## Where this stops

[Jin and colleagues’ ChainSWE](https://arxiv.org/pdf/2607.02606#page=6) separates conversation history from the repository a coding agent inherits. In their reported aggregate, success was 58.9% under the oracle history of fixes, 36.5% on the evolving repository and 36.9% when also carrying memory. A transcript reset leaves a damaged repository in place. My parcel questions deliberately remove that channel.

For a real tool-using agent I would branch from the same checkpoint into four conditions, crossing original or reset history with original or repaired external state. I would score the next valid action, the final external state and the cost of recovery separately. [My voice-agent tests](/voice-agents/) give one reason to care. A retry may fix the final state after a premature write has already occurred.

The [rotation generator and scoring code](/data/decision-decay/paths.py) and [complete turn counts](/data/decision-decay/paths.json) are public. These are exploratory results on a deterministic routing task. All eight correct decisions are one deliberately strict reliability criterion. An application that permits recovery needs a different loss function.
