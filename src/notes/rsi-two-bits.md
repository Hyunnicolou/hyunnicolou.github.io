---
title: "The Benchmark With Only 16 Strategies"
description: "Two observations let a fixed rule reach 89.61%. I checked every possible decision rule before spending a GPU hour."
topic: "RSI"
tags: ["recursive self-improvement","benchmark","software versions","two bits","controls","ceiling","negative results","numpy","CPython"]
date: 2026-12-27
order: 14
draft: false
dataFigure: "rsi"
---

I had a benchmark where a simple rule improved accuracy by 6.06 percentage points. I was ready to ask whether a model could write a better rule. Then I counted the possibilities. There were only sixteen.

## Which version is answering?

Suppose a library upgrade changes whether some inputs are accepted. You have both implementations and can probe a service that mostly uses one of them. After two probes you must choose which implementation to use for all the remaining inputs.

The controller sees just two bits. A zero means the probe agrees with the old implementation. A one means they disagree. The four possible histories are `00`, `01`, `10` and `11`. For each history, keep the old version or switch. That makes 2⁴ possible deterministic rules.

Try requiring both observations to disagree before you switch. Then compare the errors you avoid with the corrections you give up.

<!--figure-->

## Where those numbers come from

I wrote inputs and recorded actual outputs from two versions of each library. I turned the outputs into binary decisions and simulated which version answered the probes. The deployment frequencies below are choices I made for the test.

| Pilot task | Inputs | Changed | Keep old | Switch on any mismatch |
| --- | ---: | ---: | ---: | ---: |
| CPython dates | 60 | 24 | 80.24% | 87.86% |
| Email validation | 50 | 8 | 92.99% | 94.61% |
| NumPy integer conversion | 44 | 20 | 77.42% | 86.37% |

I compared CPython 3.10.16 with 3.12.11, email-validator 1.3.1 with 2.4.0, and NumPy 1.26.4 with 2.2.4. The development tasks were packaging and Pydantic. I required at least five changed and five unchanged inputs per project. Two other collections fell short, with two changes in 41 dateutil inputs and none in 40 yarl inputs. I knew some change counts when supplementing the pilot, before comparing policy scores.

For every scenario I removed four probe inputs from the target set, even when the controller saw only the first two observations. In one third of the scenarios all four probes could distinguish the versions. In another third I sampled uniformly without replacement. In the rest none could distinguish them.

Old and new deployments were equally likely. Half the time all four requests went to the main version. Otherwise one randomly chosen request went to the other version. The remaining targets always used the main version. I integrated the possible probe patterns and transient positions with their sampling probabilities, weighting each project equally.

## Why one mismatch was enough

Consider a history of `10`. If both probes distinguish versions, there are two equally likely explanations. The old version was running and the first request went astray. Or the new version was running and the second request went astray.

Now suppose only the first probe could tell the versions apart. The second bit must be zero. Under the old deployment, the first request must be the exceptional one to produce a one. That has probability 1/8. Under the new deployment the first request produces a one with probability 7/8. Switching wins in that case.

The same reasoning applies to `01`. Two mismatches are impossible on an old deployment with at most one transient. With `00`, keeping the old version either wins or ties. Weighting each possibility by how many changed targets remain preserves those preferences.

The rule chosen on the development projects topped the 16-rule table on each pilot project. A randomized policy can only mix those scores. For this metric and this information set, the benchmark had no room left.

## The cost of the winning rule

Switching on any mismatch moved mean accuracy from 83.55% to 89.61%. It corrected 7.76% of weighted targets and broke 1.70%. On old deployments with one transient, staying put was perfect and the winning rule scored 93.20%. Requiring two mismatches eliminated harmful switches but reduced overall accuracy to 87.68%.

A different cost for a false switch, or a different frequency of upgrades, could change which policy I’d use. The ceiling belongs to this specific design. I stopped before model inference and changed the task. In the [next pilot](/notes/rsi-when-to-edit/) the program had to decide which individual predictions to change without access to the new implementation.
