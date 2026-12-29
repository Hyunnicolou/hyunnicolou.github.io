---
title: "How Fast Does an Industry Ranking Go Stale?"
description: "I moved the ranking window back without moving the outcome month. The newer ranking gained 1.11 percentage points over six months, with little evidence of a change in that gap across eras."
topic: "Quant Research"
tags: ["decision decay","research methods","factor decay","industry momentum","rank IC","block bootstrap","signal age","publication bias"]
date: 2026-12-29
order: 4
draft: false
dataFigure: "decayNote"
---

If I read the same market signal six months later, how much of its information is left? If the signal works less well in a later decade, is that the same effect?

I can vary the age of the inputs while keeping the outcome month fixed. I can also repeat the exercise in an earlier and a later period. The distinction matters. In this panel, fresh and stale predictions both weakened slightly in the later sample. The difference between them barely moved.

## One month, five rankings

I used the [30 Industry Portfolios](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/Data_Library/det_30_ind_port.html) from Kenneth French’s library. These are US value-weighted monthly returns including dividends. For each industry i and outcome month t, my score at age a was

```text
score(i,t,a) = ∏ from j=2 to 12 of (1 + return(i,t−j−a)) − 1
```

That is eleven consecutive months of compounded returns. Age zero skips the immediately preceding month. For an outcome in January 2025 the age-zero ranking uses January through November 2024. The age-six ranking uses July 2023 through May 2024. Neither uses the January 2025 outcome.

In each of 720 common months from January 1966 through December 2025 I compared every pair of industries. I gave each ranking a point if it put the higher-returning industry ahead, zero for getting it backwards and half for a tie in either score or outcome. I averaged the 435 pairs within a month, then averaged months.

<div data-figure></div>

This is a public diagnostic of an aging rule. The choice of industry momentum follows a long empirical literature, including [Moskowitz and Grinblatt](https://www.aqr.com/Insights/Research/Journal-Article/Do-Industries-Explain-Momentum). Their formation windows, industry definitions and long–short portfolios differ from this experiment. I care about the order of every pair and a single, shared outcome month. A multi-month holding return can average over precisely the short-lived difference I want to see.

## A paired comparison

| Extra age | Ordering credit | Mean rank IC |
| ---: | ---: | ---: |
| 0 months | 51.982% | 0.0559 |
| 1 month | 52.003% | 0.0548 |
| 3 months | 51.461% | 0.0401 |
| 6 months | 50.871% | 0.0240 |
| 12 months | 49.409% | −0.0162 |

Rank IC is the monthly Spearman correlation between the 30 scores and subsequent industry returns, averaged over months. Pair credit instead asks how often the ordering agrees. They need not rank nearby ages in the same order.

I specified **age zero minus age six** in the [analysis plan](https://github.com/Hyunnicolou/hyunnicolou.github.io/blob/928b496a736a8a295f49314c0f02f52c6015dacf/public/data/decision-decay/protocol.md). The difference was +1.111 percentage points with a 95% interval of +0.367 to +1.848. The unit here is a percentage point of ordering credit. I calculate portfolio returns separately.

The newest ranking did not win at every age. The one-month-old ranking had slightly higher credit. The exploratory zero-minus-one gap was −0.020 points [−0.261, +0.234]. The twelve-month point estimate lay below 50%, with its interval extending above 50%. Five points like these would make a poor basis for a precise exponential half-life or a rule that automatically reverses an old signal.

## What the newer information changed

The two rankings disagreed on 100,469 of 313,200 pair-months. The newer one corrected 51,921 calls and spoiled 48,440. Another 108 changed calls met tied realized returns. Of all pair-months, 16.58% were repairs and 15.47% were damage. The difference of 3,481 correct calls is the entire primary estimate.

That count is useful accounting. Taking 313,200 independent draws would give fictitious precision. Each industry appears in 29 pairs every month and successive rankings reuse ten formation months. I kept the cross-section intact and resampled the **monthly paired differences** with circular 24-month blocks. Each of 4,000 draws starts blocks at random months, wraps at the end of the sample and averages 720 selected months. I used percentile limits and seed 20261229.

| Check | Fresh minus six months, percentage points |
| --- | ---: |
| 12-month blocks | 1.111 [0.332, 1.884] |
| 24-month blocks | 1.111 [0.367, 1.848] |
| 36-month blocks | 1.111 [0.468, 1.763] |
| Remove the largest absolute monthly difference | 1.060 |
| Stop in December 2020 | 1.193 |
| Omit one calendar decade at a time | 0.967 to 1.210 |

The omitted peak month was February 2010. The calendar check includes partial decades at the ends. In 399 reference permutations, I reassigned outcomes across industries within each month, using the same reassignment for all ages. The central 95% of those gaps ranged from −0.511 to +0.452 points. This check breaks the identity of industries and changes cross-month dependence. It is a diagnostic of the scoring pipeline. I use the blocks for uncertainty.

## Aging and calendar change give different answers

| Outcome period | Age zero | Age six | Paired gap |
| --- | ---: | ---: | ---: |
| 1966–1995 | 52.54% | 51.44% | +1.10 pp |
| 1996–2025 | 51.42% | 50.30% | +1.12 pp |

The first interval for the gap crosses zero and the second does not. That observation alone says little about whether the periods differ. In a follow-up I resampled each era independently and subtracted their paired gaps. The late-minus-early change was **+0.021 points** [−1.406, +1.535]. That interval leaves room for material change in either direction. The corresponding changes in fresh and old credit were −1.12 and −1.14 points, also imprecise.

Aging the signal changes which observations enter the score. These moving windows overlap. The comparison does not track the market’s response to one dated news release. [Bowles, Reed, Ringgenberg and Thornock](https://www.boonebowles.com/assets/papers/anomaly-time.pdf#page=5) start their clock at the first release of usable information. Their study explicitly leaves continuously updated momentum signals out of that design. For their 28 announcement-linked anomalies, Table V reports average annualized abnormal returns of 9.84% in month one and 1.99% in months five through twelve. Applying those figures to a return ranking would change both the clock and the estimand.

## A different clock starts at publication

[McLean and Pontiff](https://gwern.net/doc/economics/2016-mclean.pdf#page=13) compare 97 predictors with their original study samples. Returns were 26% lower after the original sample but before publication, and 58% lower after publication. Both use the original sample as the baseline. [Linnainmaa and Roberts](https://faculty.wharton.upenn.edu/wp-content/uploads/2016/11/anomaliesRFS2017.pdf) also look backward. Weak performance before an original study window is difficult to attribute to a paper that had yet to appear. Selection and historical differences matter.

The scope of the publication result also changes across markets. [Jacobs and Müller](https://ideas.repec.org/a/eee/jfinec/v135y2020i1p213-230.html) study 241 anomalies in 39 markets and find a reliable post-publication decline only in the United States in their main analysis. I have one US industry panel, no adoption dates and no observation of capital following this rule. My 1996 split supplies no evidence about who traded the signal away.

## How far back the data go

The source was the October 2026 vintage of the [French Data Library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html). I used formation history from December 1963, including the prior portfolio needed for turnover. The downloader stops on a missing or duplicated month, missing-return markers or an invalid return. The library updates past observations, and its January 2025 release changed the return construction. The series is a modern reconstruction of history. A vintage available at each historical decision date could differ.

Both halves are retrospective. I used no training sample, no parameter search and no live orders. A timestamped question does not turn decades of familiar returns into a fresh investment holdout. The [timing checks](/data/decision-decay/panel.py), [summary statistics](/data/decision-decay/panel.json) and [exploratory contrasts](/data/decision-decay/margins.json) let a reader inspect the comparison without redistributing the underlying return history.
