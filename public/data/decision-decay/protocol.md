# When a decision goes stale

Jiaqi Guo · 29 December 2026 · Prospective analysis plan

This is a timestamped plan for a public research note. It is not a registered report. I wrote it after reading earlier work and before scoring these comparisons. I checked the Colab runtime, public model revisions and data-file layout. I already knew the older [RSI pilot](https://hyunnicolou.github.io/notes/rsi-when-to-edit/) and [factor research system](https://hyunnicolou.github.io/notes/automated-factor-research/). Neither is a new holdout. Corrections, exploratory checks and deviations will be named in the report.

## Questions and common accounting

Does a past assistant decision interfere with a fresh decision on the same evidence? Does refreshing an industry ranking improve its ability to order next-month returns? Can either contrast identify why a process decays?

For two decisions against a common outcome, let d be new credit minus old credit. Keep the positive part of d as repair and the positive part of −d as damage. Average both over all decisions, then subtract. Also count changed decisions. Correcting many errors can coexist with negative net value. An action can remain the same for a good reason. Estimate the contrasts even if their signs reverse.

## A. Replay a frozen controller

I will use Google Colab with the two public Qwen2.5 Instruct checkpoints pinned in [cases.py](cases.py). The 1.5B checkpoint is primary. The 0.5B checkpoint is a scale check within one family. No fitting, sampling, prompt selection, network tool calls by the model or external customer data.

Each of 96 seeded blocks crosses a smaller/larger instruction, two assignments of new counts to A and B, and an old optimum that stays or reverses. All 768 episodes are retained per model. Both counts are two-digit integers. The deterministic oracle follows the latest verified comparison. The fresh single-turn condition removes the earlier transcript. Its current cases repeat across old optima.

Use the checkpoint chat template. At each choice, take the larger of the A and B next-token logits, A on an exact tie. Verify that both are single tokens. This is a two-action constrained policy. Also measure how often the unrestricted top token is one of these actions. A correct constrained choice does not establish ability to generate a whole tool call.

First record the controller's actual choice on the earlier request. Replay the preceding user request verbatim, then render the assistant reply as A, B or X, with X defined as no recorded choice. The recorded path selects its own A or B branch. Reuse the exact latest request. Verify that the three rendered histories have equal token counts and differ only at the decision token. Compare no intervening ticks to four scripted acknowledgement exchanges. Elapsed time is not manipulated. Keep counts, tools and instruction fixed across reply interventions.

Primary estimate: accuracy with X minus accuracy with the controller's recorded reply at zero ticks on the 1.5B model, all cases. Separately report stable and reversed optima, masking relative to a forced correct or incorrect reply, the fresh prompt, the previous choice with no update, the four-tick comparison and the smaller model. Expect more benefit from masking after reversals than after stable choices. A zero or adverse pooled effect remains a result. A forced incorrect answer is an intervention, not a sampled failure. Compare alternative paths on common cases, not only on prior mistakes. Check both option assignments.

Bootstrap whole eight-episode blocks with replacement, 4,000 draws, seed 20261229. Use 2.5 and 97.5 percentiles. Intervals reflect case variation under this generator, not model or domain diversity. Repeat a fixed subset in reversed order with smaller batches to check numerical stability. If a model is unavailable, report the gap. Never substitute a result without labeling the change.

## B. Age a public ranking

Use the [Kenneth R. French Data Library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html), 30 Industry Portfolios, monthly value-weighted returns including dividends. Record the actual source vintage. Use January 1966 through December 2025 for outcomes. The first and last 30 years are fixed descriptive eras, not a prospective holdout. Earlier months supply formation history. Stop on missing, duplicate or invalid required months. No individual stock selection, proprietary factors or private observations.

At the start of target month t, rank the compound return over months t−12−a through t−2−a inclusive for a in {0, 1, 3, 6, 12}. Age zero already omits month t−1. No tuning. Compare the 435 unordered industry pairs at each date. Credit the higher-ranked industry if its month-t return is higher. Give half credit to a tied score or outcome. Weight months equally. Report rank IC (Spearman correlation across the 30 industries), decision turnover and a shuffled-outcome reference with independent within-month permutations.

Primary estimate: paired difference in ordering credit between age zero and six, fresh minus stale. I expect a positive gap. A flat or inverted age profile would count against a simple monotone story here. Compare the same timing across eras. A gap between eras does not identify publication, crowding or the breakdown of an economic mechanism.

For uncertainty use a circular moving-block bootstrap of common months, block length 24, 4,000 resamples, seed 20261229. Resample separate eras within each era. Repeat the primary interval at 12 and 36 months. Keep entire cross-sections intact. Examine leave-one-decade-out estimates, deleting the largest absolute monthly gap, and moving the end back five years. Secondary intervals are descriptive. No multiple-comparison search or preferred trading rule.

To connect direction to magnitude, split one unit of capital equally among all pairs. Each pair allocates to its predicted winner, splitting score ties. Combine to 30 long-only target weights before measuring turnover. Compare the shared-month returns of the two rankings and an equal-weight baseline. Also show the one-step comparison with drifting the previous fresh portfolio without trading. Distinguish an old signal rebalanced every month from not trading.

Assume fractional weights and frictionless execution at the start of each month before charging costs. Start from the prior month's target after its return drift. Charge 0, 10 or 50 basis points on every dollar bought or sold, using the sum of absolute changes in weights. Subtract this first-order charge from simple monthly returns. No leverage, borrowing, taxes, intra-month execution, explicit market impact or capacity model. The portfolios are research series with revised history, not point-in-time investable funds. No historical source rows will be republished.

## C. Identification check

Use a constant conditional-survival example and an exact binary-channel construction. A fair hidden sign X has outcome Y = XM, observed proxy Z = XS and implemented choice ZF. Conditional on age, independent signs M, S and F have initial means 0.8, 0.9 and 0.95. In three separate worlds multiply just one mean by 2^(−age/4), ages 0 through 16. Enumerate the states. Test whether net directional edge E[YZF] separates these worlds, which intermediate observables help and which channel-specific resets recover the lost edge. Check a dependent-error counterexample. This is an identification argument under specified assumptions, not an empirical estimate of a shared half-life.

## Boundaries

Report both primary comparisons with separate units and uncertainty. Do not pool them or attach a joint significance test. Publish aggregate findings, source links, explicit checks and the clean reproduction code. Withhold private implementations and raw financial records. Any additional analysis is exploratory.
