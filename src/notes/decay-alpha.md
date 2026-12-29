---
title: "A Better Ranking Can Still Be a Bad Trade"
description: "Refresh or hold? The answer changes with the counterfactual. I reconcile pair accuracy with portfolio returns, costs and factor-adjusted intercepts."
topic: "Quant Research"
tags: ["decision decay","research methods","alpha decay","factor momentum","transaction costs","execution","turnover","factor exposure"]
date: 2026-12-29
order: 5
draft: false
dataFigure: "decayNote"
---

The newer ranking correctly ordered 3,481 more industry pairs than the six-month-old one. To decide whether I would pay to refresh it, I needed two things the count omitted. How large were the wins and losses? What would I already own if I did nothing?

The gross answer was +7.88 basis points a month relative to an older ranking and −0.70 relative to leaving last month’s fresh portfolio alone. Both numbers came from the same 720 months.

## One dollar across 435 pairs

I used the [public rankings from the previous note](/notes/decay-ranks/). Give each pair 1/435 of a dollar. Put that amount in the predicted winner. A score tie splits the amount equally. Aggregate the 435 little decisions before charging for trades.

With ascending ranks from 1 to 30, each industry beats exactly rank − 1 others, counting a tie as half a win. Its final weight is (rank − 1)/435. The weights are nonnegative and sum to one. The highest rank gets 29/435 of the portfolio. This is a deliberately simple way to turn a direction into an amount.

<div data-figure></div>

The upper two rows show the mean difference between two portfolios. The last two show the intercept of the **gross** difference after adjusting for common returns. The cost control changes only the second row.

## Why 1.11 points became 7.88 basis points

For a pair of industries in a particular month, let d be the fresh ranking’s ordering credit minus the older ranking’s credit. Let m be the absolute gap between their realized returns. A repair contributes +m, a damaged call contributes −m and an unchanged decision contributes zero. A split vote gives the appropriate half contribution.

Because the portfolio budgets are equal, I can verify the following identity every month.

```text
fresh return − stale return = average over pairs of d × m
```

Across all months the repairs contributed +70.52 basis points per month and the damaged calls cost 62.64. The average absolute spread was 4.254% on repairs and 4.050% on damaged calls. The relatively small difference between two large totals is the result that needs an uncertainty interval.

Another split makes the unit conversion explicit. E[dm] = E[d]E[m] + Cov(d,m). Using the overall average spread of 4.318% on every pair would give 4.80 basis points. The covariance term supplies another 3.08. A sufficiently negative covariance could have reversed the sign even with an improvement in ordering.

I [rebuilt the portfolios](/data/decision-decay/panel.py) with a separate loop over all pairs and checked them against rank weights and realized return differences. The [accounting check](/data/decision-decay/margins.py) also reconciles the result with the dependent variable in the regressions below.

## The difference between an old signal and a decision to wait

The six-month-old signal gets recomputed each month. Its window advances one month at a time. It therefore trades almost as much as the fresh rule. A one-step wait starts from the previous fresh target, lets the previous month’s returns change those weights and makes no trade at the next boundary. Each month begins this comparison again. The waiting row measures a sequence of one-step counterfactuals. Compounding it as a buy-and-hold portfolio would ignore the monthly resets.

| Comparator | Gross gap | At 10 bp | At 50 bp |
| --- | ---: | ---: | ---: |
| Ranking aged six months | +7.88 | +7.88 | +7.89 |
| Equal industry weights | +12.73 | +11.10 | +4.58 |
| Previous fresh weights after drift | −0.70 | −2.63 | −10.31 |

All entries are the arithmetic mean of fresh minus comparator, in basis points per month. The first two columns of numbers nearly match in the first row because average two-sided turnover was 19.213% of capital for fresh and 19.226% for stale. Higher costs reduce both sets of returns. At 50 basis points, the fresh portfolio itself fell from 112.41 to 102.80 basis points a month. Its relative advantage increased by less than one hundredth of a basis point.

For a target w I compute the pre-trade weight of each industry from the previous target v and previous returns r.

```text
preᵢ = vᵢ × (1 + rᵢ) / (1 + v · r)
turnover = Σᵢ |wᵢ − preᵢ|
net return = gross return − turnover × charge in bp / 10,000
```

A complete sale and reinvestment costs twice the one-way charge. With no expenses the fresh-minus-drift interval was [−2.23, +0.89] basis points. At 10 bp per dollar traded it was [−4.18, −1.01]. A more current target can still be too expensive to reach.

These charges are illustrative. I assumed fractional holdings and instantaneous trading at the month boundary. There is no shorting, leverage, tax, borrowing, impact or capacity model. The underlying industry membership changes, and turnover in the 30 labels omits the trades needed to maintain each industry portfolio. [Novy-Marx and Velikov](https://mysimon.rochester.edu/novy-marx/research/ToAatTC.pdf) show why the distinction matters. Different thresholds for entering and retaining positions can reduce costs, while other ways of reducing trading also change the signal being held.

## How much of the spread was familiar?

After seeing the raw difference I ran an [exploratory spanning check](/data/decision-decay/extension.md). I regressed each monthly difference on the [US five factors](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/Data_Library/f-f_5_factors_2x3.html) and then added the [US momentum factor](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/Data_Library/det_mom_factor.html). Both portfolios are fully invested, so the risk-free return cancels in their difference. I refitted the regression on each of 4,000 common 24-month circular block samples.

| Fresh minus six months | Estimate in bp | 95% interval |
| --- | ---: | ---: |
| Gross monthly mean | 7.88 | [3.31, 12.89] |
| Five-factor intercept | 5.76 | [−0.21, 10.72] |
| Five factors plus momentum | 0.73 | [−4.70, 6.13] |

The momentum loading was 0.073 [0.054, 0.092]. Momentum sorts stocks on a related prior-return window. The industry and stock sorts are different, but their shared exposure is economically plausible. The regression with momentum explained about 21.6% of monthly variation. The change in the intercept is a change in benchmark. It does not imply that momentum explains every monthly move.

In the 1996–2025 half the six-factor intercept was +6.67 bp [0.14, 13.42], compared with −1.65 [−9.53, 5.32] in the earlier half. I show that favorable split alongside the full-sample estimate. This follow-up includes multiple periods, comparators and models, with no simultaneous correction or untouched confirmation period. A near-zero full-sample intercept cannot rule out a useful effect either.

## What would identify the source of decay?

My [factor research system](/notes/automated-factor-research/) separates a hypothesis about an economic driver from a measurable score and a portfolio. Here I can observe the latter two and the returns. I cannot observe how much capital followed these rankings or whether the information that once made them useful has disappeared.

[Lou and Polk](https://personal.lse.ac.uk/polk/research/comomentum.pdf) use abnormal return correlations within groups of momentum stocks as a proxy for arbitrage activity. They find different subsequent behavior when those stocks move together more strongly. That design calls for richer data than my industry panel. A common omitted risk can also raise correlations. In a recent [return-decay study](https://arxiv.org/abs/2512.11913), Lee shows how overlapping observations can create a same-period tail association without useful forward prediction. A rolling performance chart can confuse those two estimands.

[Choy, Lewis and Tan](https://kclpure.kcl.ac.uk/ws/portalfiles/portal/208085419/Fundamental_Return_Author_Accepted_Manuscript.pdf#page=7) approach the issue through model-implied fundamentals. Changes in those spreads account for much of the attenuation in investment and profitability anomalies under their model. Their account is less complete for other categories. That is a different explanation from competition trading away a fixed opportunity.

My next test would need independently dated news about the driver, an observable change in adoption and actual execution records. Until then I can defend a narrower result. Signal age changed the ordering of the same outcomes. Whether an update added value depended on the size of the mistakes, the existing holdings and the benchmark used to define alpha. An [agent deciding whether to change its answer](/notes/decay-replay/) faces a related accounting problem. Nothing in these experiments says the two systems age at the same rate.
