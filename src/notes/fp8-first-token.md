---
title: "A 36 ms wait and an 11 s first token"
description: "Six requests broke my prediction about queueing. Their timestamps show where the time went after the scheduler first picked them up."
author: "Jiaqi Guo"
topic: "Inference"
tags: ["FP8","audio inference","A100","Voxtral","mixed duration","TTFT","709 blocks","counterexample","chunked prefill"]
draft: false
date: 2026-12-28
order: 13
dataFigure: "fp8Note"
---

I made a prediction before timing a new set of recordings. If the six prompts in a burst were too large for 546 cache blocks but small enough for 1,092, doubling the pool should shorten the wait for the scheduler.

Two bursts behaved that way. On the third, the smaller cache was already giving me a p95 wait of 36 milliseconds. The p95 time to the first token was over eleven seconds.

## How the third burst got into the test

I selected 54 new talks from the speaker-adaptation training partition of [TED-LIUM 3](https://arxiv.org/abs/1805.04699). The selection excluded previously used talk IDs and presenter name prefixes. Each new talk supplied one clip. The end point was an annotated boundary near a target duration, with checks for speech density, gaps and audio coverage.

For each group of six I added the prompt lengths in 16-position blocks, rounding up separately for each request. I wanted three bursts below the smaller capacity, three between the capacities and three above both.

The first attempt failed before timing. Two planned high-demand groups needed only 1,013 and 1,061 blocks. I exchanged two pairs of clips using encoded lengths alone and kept all 54 recordings. That matters if you want to interpret this as a test on a random workload. I deliberately constructed the pressure conditions.

The final middle group contained bursts of 639, 639 and 709 blocks. I rotated the order of the three workload groups and the three engine configurations across cards. Each recording kept the same position across the formats.

<!--figure-->

The first 639-block burst is a useful warning. FP8 reduced p95 initial wait from 3.754 s to 0.283 s. The whole call finished a little **later**, in 15.94 s instead of 15.83 s. The request that determines the tail of the queue needn’t determine when the last transcript finishes.

## Three clocks for the 709-block case

For each request I could read the queue-entry, first-scheduled and first-token timestamps. The engine separately reported time to first token (TTFT) from arrival, which can precede queue entry. I computed each interval on a single request before taking [linearly interpolated percentiles](https://numpy.org/doc/stable/reference/generated/numpy.percentile.html).

| Cache | Wait | Scheduled to first | TTFT |
| --- | ---: | ---: | ---: |
| BF16, 1 GiB | 0.036 | 11.107 | 11.118 |
| FP8, 1 GiB | 0.039 | 0.948 | 0.966 |
| BF16, 2 GiB | 0.037 | 0.902 | 0.919 |

All entries are p95 seconds. Try adding the first two numbers in the first row. You get 11.143, greater than the end-to-end p95 of 11.118. The requests can rank differently under each clock. Subtracting two p95 values would make the same mistake.

With only six observations, the p95 puts three quarters of its weight on the slowest request and one quarter on the second slowest. So I checked a count, too. Two requests in the smaller BF16 pool spent over eight seconds **after** first scheduling before the first token appeared. Neither larger pool had any.

[Chunked prefill](https://docs.vllm.ai/en/v0.19.1/configuration/optimization/) lets the scheduler start on a prompt before it can finish processing it. A request can also lose access to memory later. The timestamps locate the delay after first scheduling. They don’t identify which event caused it.

## Who benefited?

Across all nine bursts, the median TTFT at 1 GiB got worse, from 0.623 s to 0.837 s. The p95 improved from 31.510 s to 1.601 s. I would give both numbers to someone designing a user interface.

Under the [stop and timing rule](/notes/fp8-load/), 39 of 54 BF16 requests passed. FP8 kept all 39 and added 12. Among the extra 12, two transcripts had more word edits, one had fewer, and nine had the same count. Together they added one edit over 6,655 reference words. Across all 54 the two formats tied at 2,834 edits over 21,680 words.

A faster tail and a slightly slower middle can coexist. The useful question for this test was how often a recording crossed a specific waiting-time limit and what happened to its transcript when it did.

---

These were offline A100 measurements with one timed observation per clip and configuration. The 2 GiB BF16 control also passed 51 of 54. In the [three high-demand bursts](/data/fp8.json), even the larger pool was too small for all six complete prompts. FP8 still reduced first-token p95 in each burst. This test says little about how often these cases occur in live traffic.
