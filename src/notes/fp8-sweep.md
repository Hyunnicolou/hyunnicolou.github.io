---
title: "Where did the FP8 speedup go?"
description: "I followed a positive throughput number back to its source. A failed replay and thirty H100 measurements changed the sign of the result."
author: "Jiaqi Guo"
topic: "Inference"
tags: ["FP8","audio inference","H100","Voxtral","throughput","vLLM","LibriSpeech","reproducibility","9.2%"]
draft: false
date: 2026-12-28
order: 10
dataFigure: "fp8Note"
---

At 32 concurrent requests, an early table suggested that switching Voxtral’s key–value cache to FP8 bought us 9.2% more throughput. By the time we had a reproducible sweep, FP8 was 6.6% slower.

I followed the positive number back through the analysis. An early summary contained a single set of rates, entered as constants. I couldn’t get from that table back to a set of timed requests.

The [public manuscript](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/paper/main.tex) already uses the corrected sweep. This is how I decided which result to keep.

## A load test that timed the wrong thing

The first useful clue was a failed replay. The client asked for a model name that the server hadn’t registered. Every request in that attempt came back with HTTP 404. From a thread pool’s point of view, an error response is still a finished task.

I discarded that attempt. It explains why one replay was unusable. I don’t know how the original positive number was produced, so I can’t blame the 404s for it.

That distinction changed the order of my benchmark checks. Before I look at elapsed time, I want a count of requests submitted, successful responses with usable text, failures by status, and outputs that hit the generation limit. Each supports a different numerator. A quickly returned error should never improve a speech recognizer’s score.

## Thirty rates worth keeping

The recovered sweep used the first 100 short [LibriSpeech test-clean](https://www.openslr.org/12/) inputs in the benchmark, a single 80 GB H100, [Voxtral Mini 3B](https://huggingface.co/mistralai/Voxtral-Mini-3B-2507) and vLLM 0.19.1. We limited generation to 256 tokens and model length to 2,048. At each of five client concurrency levels we ran each cache format three times.

<!--figure-->

At 32 clients, the slowest BF16 run still finished 0.72 more requests per second than the fastest FP8 run. Using the means printed to two decimals, the relative change is

```text
100 × (11.43 / 12.24 − 1) = −6.62%
```

The figure takes means from the individual rates as printed. The archive’s summary percentages at one and four clients differ by 0.1 percentage point from that calculation. I don’t have more precise run values, so I show all the inputs to the calculation.

The sign was the same at every load we measured. In fact, even at one client, the highest FP8 rate was 3.10 and the lowest BF16 rate was 3.13. That’s a description of these repetitions. Three runs over the same clips give me very little information about a different mix of speakers or durations.

For an estimate of the cost of one serial request, I might invert a rate. At 32 clients, taking the reciprocal would instead give me the mean time between completions across the pool. I can’t tell you how long the slowest listener waited from this graph.

## The control the sweep was missing

The [startup measurement](/notes/fp8-voxtral/) counted 534,720 BF16 slots and 1,069,440 FP8 slots with the context limit set to 4,096. The sweep had a different limit. It also allowed the scheduler to process at most [four sequences per iteration](https://docs.vllm.ai/en/v0.19.1/api/vllm/config/scheduler/). Neither the startup capacity nor the number of client threads tells me how many cache blocks were occupied.

A flat curve made the audio encoder a plausible suspect. It would take stage timings or a controlled intervention to make that argument. Here’s a different explanation with an observable prediction. If capacity matters only under pressure, forcing long prompts into a small pool should make FP8 useful. Give BF16 enough bytes to hold the same number of blocks, and much of that advantage should go away.

I found that [matched comparison in the A100 runs](/notes/fp8-capacity/). One question comes first. What do we count when a transcription finishes too late to be useful?

---

Data from the [public study](https://github.com/Hyunnicolou/fp8-kv-audio-llm/tree/68b236383ac23c06e650d5a5bce84ab27a2bb118/data) by Guo Jiaqi, Sun Ying, Wu Yue, and Guo Fengyi, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I checked the [individual rates and deprecation record](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/data/throughput_sweep.json), calculated the ranges and revisited the failed replay. The old positive estimate is retired.
