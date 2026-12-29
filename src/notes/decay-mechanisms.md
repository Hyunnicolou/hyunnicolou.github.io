---
title: "Three Ways to Lose the Same Edge"
description: "I built three systems with identical performance at every age. Restoring one link at a time separates them, and a dependence check shows where that explanation can fail."
topic: "Evaluation"
tags: ["decision decay","research methods","identification","RSI","causal inference","factor decay","alpha decay","agents","feedback"]
date: 2026-12-29
order: 1
draft: false
dataFigure: "decayNote"
---

An agent answers more questions correctly on turn eight than on turn one. By then, almost every conversation contains an error. A fresher ranking orders industries more accurately than a six-month-old ranking. Yet paying to update the portfolio can leave less money than doing nothing for a month.

I got both results. My question was whether agents and markets suffer from the same decay. After these tests, I would ask a more specific question first. What, exactly, would have to be restored for the missing performance to come back?

## Three identical curves

Imagine a system that sees a signal about a hidden state, takes an action and scores one point for getting the direction right. I made three versions. In one the state becomes less informative about the outcome. In another the signal becomes a poorer measurement of the state. In the third the action follows the signal less reliably.

I set the rate of decline to be identical. At age four each version gets 67.1% of its choices right. Try changing the weak link while watching the blue line. Then restore a single link.

<div data-figure></div>

The optical bench illustrates the multiplication below. Its plates represent the strengths of three statistical relationships. The order of the plates has no causal significance.

## What the observer gets to see

Let X be a fair hidden sign. Let M, S and F be three more signs, each either +1 or −1. At a fixed age they are mutually independent and independent of X. Define the outcome Y = XM, the observed signal Z = XS and the implemented action A = ZF.

- **M** links the state to the outcome. A positive sign preserves the direction.
- **S** measures how faithfully the signal reads the state.
- **F** measures how faithfully the action follows the signal.

I measure edge as E[YA]. A hit contributes +1 and a miss contributes −1. Its expectation is twice accuracy minus one. Since X² = 1, the hidden sign disappears from the product.

```text
E[YA] = E[MSF] = E[M] × E[S] × E[F]
```

The initial means are 0.80, 0.90 and 0.95. Those are signed agreements. A mean of 0.8 gives a 90% chance of a positive sign. The starting edge is 0.684 and accuracy is 84.2%.

In each world I multiply one mean by 2^(−t/4). The resulting edge is 0.684 × 2^(−t/4) in all three worlds. Four steps halve the edge. Accuracy falls from 84.2% to 67.1%, then to 58.55% after eight steps. I chose the half-life to construct the example. It estimates nothing about months in markets or turns in a conversation.

There is a stronger equivalence here. At any one age, Y and A are each marginally fair. Their joint distribution puts probability (1 + edge)/4 on each matching pair and (1 − edge)/4 on each mismatched pair. An observer who gets unlimited independent samples of just these two variables at that age still cannot tell the three worlds apart.

## One more measurement

At step four the same edge of 0.342 hides different intermediate agreements.

| Weakened link | Signal vs. outcome E[YZ] | Signal vs. state E[XZ] | Action vs. signal E[AZ] |
| --- | ---: | ---: | ---: |
| Relation | 0.360 | 0.900 | 0.950 |
| Signal | 0.360 | 0.450 | 0.950 |
| Execution | 0.720 | 0.900 | 0.475 |

Logging the intended signal Z separates an execution error from either upstream explanation. It leaves the first two rows observationally equivalent even if I see the full triple Y, Z, A. To separate those rows I need an independent reading of X, a credible intervention on the measurement process or an additional restriction. The table gives me X because I constructed the world. That column is often missing in the field.

I [enumerated all 16 states](/data/decision-decay/channels.py) at each of 17 ages. I then restored each mean separately. Only the matching intervention recovered the original edge after age zero. The intervention is surgical by construction. In an agent, removing a message can change both the information and the model’s interpretation of the task. In a market, changing a portfolio can alter both exposure and execution cost.

## How the factorization breaks

I kept the original means and generated S and F from a single uniform draw. S turns positive below 0.95 and F below 0.975. Their error events now overlap. They disagree with probability 0.025, so E[SF] = 0.95. M remains independent. The actual edge is **0.760**, while multiplying the marginal means still predicts 0.684.

Two wrong signs cancel. A policy that systematically reverses a faulty signal can look better than one that implements it faithfully. In the [replay study](/notes/decay-replay/), switching a stored A to B sometimes switched the next action in the opposite direction. That observation motivated caution about interpreting a response to history as obedience. It does not establish this particular dependence structure in a language model.

## A quantity that does travel across domains

Consider two decisions evaluated against the same outcome. Let d be the change in correctness, w the value of getting that case right and c the incremental cost of the intervention. Define w before comparing the decisions. It can depend on the realized outcome, as long as I apply the same rule to both choices. The average change in value is

```text
E[ΔV] = E[w d] − E[c]
      = E[w] × (repair rate − damage rate) + Cov(w, d) − E[c]
```

For the routing score, each correct answer earns one unit and I assign zero cost to editing the transcript. For a pair of industries I weight the decision by the realized spread and charge at the portfolio level, after offsetting trades. In the [return calculation](/notes/decay-alpha/) the covariance term alone adds 3.08 basis points a month.

There is a boundary to that analogy. My rerouted parcels cannot change the next counts. The historical comparison treats the portfolio as too small to change prices. If an action changes the outcome, the old and new policies generate different future states. I would then need to compare whole paths, including recovery and market response. Rescoring both decisions on the original outcome misses that feedback.

## Which clock is running?

A run can fail because every extra step offers another chance to err. A signal can get old within a single market regime. A relationship can change over calendar time even at a fixed signal age. A trading rule can lose value when fees rise while its forecasts stay unchanged. I need a different comparison for each claim.

The distinction mattered in my [recursive self-improvement experiments](/notes/rsi-fixed-editor/). A fixed editor written after inspection matched all 72 chosen programs, while its first-generation evidence differed in 17 of 24 comparisons. Measuring the final program alone could not reveal how much adaptive editing had contributed. The [factor lab](/notes/automated-factor-research/) raised a related issue. A new ranking, a different portfolio and a better use of research time are three separate outcomes.

There is another clock that neither of the new empirical tests manipulates. A deployed policy can change the population that will generate its next observations. [Perdomo and colleagues](https://proceedings.mlr.press/v119/perdomo20a.html) formalize this feedback through a distribution that depends on the deployed model. In the setting of [Mendler-Dünner, Ding and Wang, Proposition 3](https://papers.nips.cc/paper_files/paper/2022/file/ca09b375e8e2b2c789698c079a9fc51c-Paper-Conference.pdf#page=6), a single deterministic predictor can leave direct environmental response unidentified. I vary a reply with the next counts fixed. I never vary investors’ adoption of a signal.

Optimization against a proxy offers yet another explanation. [Gao, Schulman and Hilton](https://proceedings.mlr.press/v202/gao23h/gao23h.pdf#page=3) optimized a learned reward proxy and tracked an independent, stronger reward model. Its score rose and then fell in their setup. The stronger model supplied a reference, with all the limits of a model-based judge. Repeatedly consulting a finite evaluation set can also make a selected result look too good, the problem studied by [Dwork and colleagues](https://proceedings.neurips.cc/paper_files/paper/2015/hash/bad5f33780c42f2588878a9d07405083-Abstract.html). Neither phenomenon requires a deteriorating controller.

## What I would log next

For an agent I would retain the task state just before a choice, the proposed action, what the tool actually executed and a separately checked outcome. Branch from that checkpoint with the transcript and environment reset independently. For a factor I would retain an independent proxy for the hypothesized driver, signal timestamps, target weights, executable prices and realized costs. Variation in adoption would be necessary to test whether users of a signal helped erode it.

The common result is a limit on inference. The same output curve admits several explanations, with different interventions that would work. My [original plan](https://github.com/Hyunnicolou/hyunnicolou.github.io/blob/928b496a736a8a295f49314c0f02f52c6015dacf/public/data/decision-decay/protocol.md) defines two separate comparisons. The next four notes report them, including the cases where my preferred explanation fared poorly.
