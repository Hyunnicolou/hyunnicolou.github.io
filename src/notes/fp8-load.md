---
title: "When the fastest batch misses 57 of 64 targets"
description: "A large batch finished the work sooner. Only seven requests met both timing limits and stopped on their own. Which batch would you choose?"
author: "Jiaqi Guo"
topic: "Inference"
tags: ["FP8","audio inference","A100","Voxtral","TTFT","goodput","preemption","concurrency","p95","latency"]
draft: false
date: 2026-12-28
order: 11
dataFigure: "fp8Note"
---

If I had a queue of 64 recordings to transcribe overnight, I’d be tempted to submit them all at once. With a 1 GiB FP8 cache, that was the quickest way through this particular list. The median pass took 253 seconds.

Suppose the person who submitted the last recording is watching the screen. The 95th percentile of the time to the first token was 211 seconds. A good number for the person paying for the GPU can be a very bad number for someone waiting for text.

## What counts as a successful request?

I went back to an offline Voxtral Mini 3B sweep on an A100. The engine used vLLM 0.19.1 with FlashInfer. A blocking call submitted a burst of requests. The next burst started once the previous call returned. Each pass through the list had 64 positions, with four repeated recordings and 60 distinct inputs. I kept the repeats because they consumed time and memory.

The saved evaluation counted a request as a pass if it met all three conditions.

- The first token arrived within eight seconds of engine arrival.
- Mean spacing between generated tokens was at most 40 milliseconds.
- Generation stopped naturally before exhausting the 4,096-token allowance.

These were descriptive limits for the experiment. They allow a slow finish. A 2,000-token transcript with a steady 35 ms between tokens can pass even if the final word takes more than a minute to arrive. And a fluent but inaccurate transcript can pass, too.

## Three ways to choose a batch size

I divided the number of passes by the elapsed time for the entire list, including time spent on every failed request. For the tail measurements I computed a p95 over the 64 requests first. Each point in the figure is the median of three pass-level measurements, in the same input order.

<!--figure-->

A burst of four gave FP8 62 passes. The other two requests hit the length limit at every load under both formats. Under a rule that required all 64 requests to succeed, every setting failed.

At eight, FP8 fell to 54 passes. But it got through the list quickly enough to deliver 0.148 passing requests per second, slightly above 0.141 at four. At 64 the rate collapsed to 0.028, even as the overall pass through the list got faster. I’d choose four for coverage with the least elapsed time among the tied settings, eight to maximize this particular rate, and 64 for the shortest total job. The small difference between four and eight warrants testing another ordering before committing to either.

## What changes between four and eight?

With four at a time, the BF16 p95 first-token latency was 19.318 s. FP8 brought it down to 1.036 s. The [short H100 benchmark](/notes/fp8-sweep/) would have given me little reason to expect that.

At eight, pay attention to two different clocks on the **FP8** side. The p95 wait from queue entry to first scheduling was only 0.344 s. Yet the first token took 14.250 s at p95. Using the first scheduling and first token timestamps on each request, I get a p95 of 14.115 s for the interval between them.

The sampled cache occupation reached 100%. The cumulative preemption count rose by 19 during each eight-at-a-time pass. [vLLM can preempt work under memory pressure](https://docs.vllm.ai/en/v0.19.1/configuration/optimization/). Those counters were sampled across the engine. They can’t tell me which request lost time to preemption.

The candidates for a better explanation were the memory budget, the arithmetic and the particular mix of long and short prompts. In the [next comparison](/notes/fp8-capacity/) I hold the lengths much steadier and change how many bytes each format gets.

---

The A100 data here cover 42 settings including repeats, or 2,688 timed requests. The [download](/data/fp8.json) includes all 42 summaries. These were closed batches on a fixed list. An arrival process with background traffic could change the best batch size.
