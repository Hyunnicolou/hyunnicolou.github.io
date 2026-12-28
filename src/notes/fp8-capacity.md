---
title: "Give BF16 twice the memory"
description: "I matched the number of KV blocks in both directions. With three-minute recordings, two very different cache formats gave almost the same wait."
author: "Jiaqi Guo"
topic: "Inference"
tags: ["FP8","audio inference","A100","Voxtral","FlashInfer","matched capacity","KV cache","546","1092","vLLM","queueing"]
draft: false
date: 2026-12-28
order: 12
dataFigure: "fp8Note"
---

I ended [a short note on Voxtral](/notes/fp8-voxtral/) with a control I wanted to see. Give BF16 enough memory to hold as many tokens as FP8. Does the queue clear just as quickly?

I had the comparison in a separate set of A100 measurements. I also had its mirror image. Take half the memory away from FP8. If block capacity explains most of the gain, the long wait should come back.

## What fits in one GiB?

Start with a single [Voxtral Mini 3B](https://huggingface.co/mistralai/Voxtral-Mini-3B-2507) decoder block of cached states across the model. For each of 30 layers, the allocation holds keys and values for 16 positions, eight KV heads and 128 coordinates per head. That gives me a way to predict the allocation before looking at the log.

```text
30 × 2 × 16 × 8 × 128 = 983,040 values per block
BF16    1,966,080 bytes    floor(2³⁰ / 1,966,080) =   546
FP8       983,040 bytes    floor(2³⁰ /   983,040) = 1,092
```

The captured cache tensors agreed. In the FP8 arm FlashInfer read one-byte storage as E4M3 with unit key and value scales. The query, incoming key and value, and output tensors at the observed calls were BF16. The [KV setting](https://docs.vllm.ai/en/v0.19.1/features/quantization/quantized_kvcache/) tells you how the past is stored. It says much less about the precision of everything that happens next.

Six nominal three-minute recordings each produced a prompt of 2,633 positions after padding. A partly filled [page](https://arxiv.org/abs/2309.06180) still consumes a block, so I round each request up separately.

```text
6 × ceil(2,633 / 16) = 990 input blocks
```

That leaves just 102 blocks for growth in the larger pool. The smaller one can’t hold all six complete prompts at once.

## The two controls

The figure uses the natural-stop follow-up. Each duration has 18 clips, drawn one per talk from the same 18 development talks in [TED-LIUM 3](https://arxiv.org/abs/1805.04699). Three A100s each handled a separate six-request call. Each engine used one card. I pooled the 18 requests for the 95th percentile and added three call durations for the total. That total measures time spent across calls. Concurrent devices can finish in less wall-clock time.

<!--figure-->

At 1 GiB the p95 wait to first scheduling fell from 19.423 s to 0.061 s. Giving BF16 2 GiB also brought it to 0.061 s. Taking FP8 down to 512 MiB sent it back to 20.039 s.

The same pattern shows up in the total time to finish. With 546 blocks the two totals were 108.48 and 109.02 seconds. With 1,092 blocks they were 56.99 and 57.40 seconds. I’m comfortable attributing much of this particular gain to how many states fit. With just three bursts per condition I wouldn’t assign an efficiency ranking to the remaining fractions of a second.

## Could shorter answers explain the gain?

A separate run forced **exactly 64 output tokens** per request. Each device processed all 18 three-minute clips. I took the p95 within each device and then the median across the three devices. At 546 blocks the BF16 and FP8 waits were 1.823 and 1.879 s. At 1,092 blocks they were 0.059 and 0.058 s. The ordering survived a fixed output length. These incomplete transcripts have no place in a quality comparison.

There’s also a reason the larger pool stopped helping with initial wait before it stopped helping with total time. In the three natural FP8 runs at 1 GiB, the final token counts would need 1,223 to 1,237 blocks if all six sequences stayed resident to the end. That sum ignores releases and scheduler reservations. I use it as a warning about pressure. Peak occupancy requires a measurement.

## Two limits on the explanation

Six shorter prompts needed 426 blocks. All six cache settings passed all 18 one-minute requests. At the other extreme, six five-minute prompts needed 1,554 blocks. The 1 GiB FP8 pool admitted work quickly, yet p95 time to first token was 25.742 s. More memory could still help.

Even the middle case contains 15,798 input positions. The scheduler could process at most 8,192 tokens per iteration. Fitting the inputs into cache doesn’t mean the engine can process them all in one step. A [mixed-duration burst](/notes/fp8-first-token/) made that distinction especially easy to see.

---

I used greedy English transcription, vLLM 0.19.1, eager execution, chunked prefill, no prefix caching, an 8,448-token context and a 4,096-token natural generation limit. Startup and one warm-up per engine were excluded. The small pools deliberately create pressure on a 40 GB A100. They describe an offline test, with no claim about typical memory allocation in a service.
