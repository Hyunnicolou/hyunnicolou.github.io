---
title: "Twice as Many KV Slots, No Speedup for Voxtral"
description: "Why 32 concurrent requests tell us so little about a cache when the server schedules at most four sequences per step."
author: "Jiaqi Guo"
topic: "Inference"
tags: ["Voxtral", "FP8", "inference", "benchmarking"]
draft: false
date: 2026-12-27
order: 2
dataFigure: "voxtral"
---

At 32 concurrent requests, Voxtral finished 12.24 requests per second with a BF16 KV cache and 11.43 with FP8. The number I’d put first in the chart caption is **4**.

That was the limit on how many sequences our scheduler could process in one step. It changes what we can learn from the benchmark.

## What doubled?

In one startup test, we asked vLLM how many token positions it could allocate for Voxtral’s keys and values on a single 80 GB H100. It reported 534,720 slots with BF16 and 1,069,440 with FP8. Each FP8 value takes half as many bytes. The pool could hold exactly twice as many token positions.

That measurement came from the startup log with `max_model_len=4096`. We measured throughput in a separate run with `max_model_len=2048`. I’d keep those settings next to the figures. They make it clear why we can’t use the first run to tell how full the cache was in the second.

## What 32 concurrent requests could tell us

We sent 100 short clips from the LibriSpeech test-clean split to Voxtral using vLLM 0.19.1 on an H100. Each point below is the mean of three runs, in completed requests per second. The precision labels refer to the KV cache.

<!--figure-->

| Concurrent requests | BF16 | FP8 |
| ---: | ---: | ---: |
| 1 | 3.26 | 3.03 |
| 4 | 11.64 | 11.05 |
| 8 | 12.71 | 11.68 |
| 16 | 12.43 | 11.61 |
| 32 | 12.24 | 11.43 |

At eight concurrent requests, BF16 was already delivering 12.71 requests per second. Increasing concurrency fourfold brought that figure down slightly, to 12.24. The FP8 curve flattened in much the same way. At 32, the FP8 mean was 6.6% lower than the BF16 mean.

We set [`max_num_seqs`](https://docs.vllm.ai/en/v0.19.1/api/vllm/config/scheduler/) to four. A client could keep 32 requests in flight while the scheduler processed at most four sequences in a single iteration. The other requests could spend time waiting. The client count alone tells us very little about demand for cache blocks on the GPU.

So the extra slots existed, and FP8 didn’t improve the request rate in this particular workload. I’d be more careful about explaining why. An audio encoder bottleneck is one hypothesis. A throughput curve alone can’t isolate the time spent in the encoder, prefill, or decoding.

## How I’d test the explanation

I’d fix the clip set, model length, and decoding settings, then vary the scheduler limit independently of client concurrency. At each setting I’d record peak cache occupancy, time waiting to be scheduled, and completed requests per second. I’d also profile each stage of the model.

For a workload that fills the BF16 cache, I’d compare three runs. Start with BF16. Switch to FP8 at the same memory budget. Then give BF16 enough memory to match the FP8 slot count. If the last two runs cut the wait by a similar amount, that would support a capacity explanation. If the request rate stays flat even as the queue clears, I’d look at where the GPU spends its time.

When you benchmark a larger KV cache, what do you plot alongside throughput to show that the extra slots are being used?

---

Based on [our public manuscript, including the capacity measurement](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/paper/main.tex#L209-L240) and the [three-run throughput data](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/data/throughput_sweep.json). Data by Guo Jiaqi, Sun Ying, Wu Yue, and Guo Fengyi, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I’ve reformatted the means and calculated the relative difference at 32 concurrent requests.
