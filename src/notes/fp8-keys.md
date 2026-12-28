---
title: "Which keys deserve sixteen bits?"
description: "A low-frequency rule won 39 of 50 comparisons. Then I gave three ways of choosing key channels the same byte budget and checked each layer."
author: "Jiaqi Guo"
topic: "Inference"
tags: ["FP8","audio inference","A100","H100","Voxtral","RoPE","mixed precision","random control","K only","RMSE"]
draft: false
date: 2026-12-28
order: 15
dataFigure: "fp8Note"
---

I had a good reason to spend extra bytes on the slowest-rotating key channels. In an early Voxtral probe, keeping the low-frequency band at higher precision produced the smallest deviation in 39 of 50 comparisons. The middle band never won.

The comparison I wanted next was against a set of channels picked without knowing anything about frequency.

## The first result

Our [earlier ablation](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/data/experiment_data/mechanism/lowfreq_ablation.json) used ten inputs and five decoder layers per input. Mean relative deviation was 0.064001 for the all-FP8 condition. Protecting the low band brought it down to 0.043304, a reduction of 32.3%. Protecting the middle and high bands brought it to 0.056290 and 0.051525.

There’s an easy way to overstate that gain. Divide by the 0.068635 from the [20-input attention replay](/notes/fp8-attention/) instead. That number comes from a different set of observations. I use the all-FP8 value measured alongside the alternatives. Even then, the 32.3% is a change in an attention diagnostic. No output words were scored.

## A budget of 160 bytes

I looked at a second, narrower control on eight LibriSpeech test-clean recordings. The A100 run captured the prefill inputs to attention at decoder layers 0, 14 and 29. I used the original queries and values throughout. Only key precision varied.

For this model, the two coordinates of a rotary pair are 64 places apart in a 128-coordinate head. Inverse frequencies decrease through the 64 pairs. Take the first 16 pairs for the high-frequency arm, the last 16 for the low-frequency arm, or use one fixed random set of 16. Keeping a pair means retaining both coordinates from the original BF16 key.

```text
All E4M3       128 × 1 byte                    = 128 bytes
Mixed key       96 × 1 byte + 32 × 2 bytes    = 160 bytes
All BF16       128 × 2 bytes                   = 256 bytes
```

Those are payload sizes per key head per position. A deployed representation would also need a way to identify the channels and a kernel to read them. Here, the code materialized the values in floating point for the reference calculation. I measured no packed-cache speedup.

## Which layer are you looking at?

For each recording and layer, I compared the attention output with a manual FP32 calculation on the same captured inputs. The figure shows mean root mean square error (RMSE) across the eight recordings. Lower is better. The reference includes the causal mask and the attention scale.

<!--figure-->

At layer 0 the high band won every comparison. At layer 14 the low band and the fixed random set split the wins, four apiece. At layer 29 the random set won all eight.

All three mixed choices improved on rounding every key channel in every one of the 24 comparisons. So the result I trust most here is less specific than the one I started with. Restoring some original key values helped on these tensors. I couldn’t count on the slowest-rotating pairs being the best choice.

## A random control with some low frequencies in it

I checked what that “random” set held. Four pairs were in the low band and five were in the high band. The control sampled across frequencies. It didn’t exclude the channels the other two arms protected.

One fixed draw is a deliberately weak baseline for claiming a universal rule. It can expose a counterexample. It can’t estimate how well a typical random set would do. And the three layers share the same eight recordings. Counting 24 independent speech samples here would triple the apparent sample size.

The first probe and this one also change different components and use different error scales. A raw RMSE at a late layer can be orders of magnitude larger than at the input. Pooling them would let the late layer choose the policy. I prefer to show the layers separately.

If I had to decide whether to implement a specialized cache, I’d ask for two further measurements. Fix the channel rule on other audio and score complete transcripts. Then measure the cost of reading that layout at the same useful capacity. The [next test](/notes/fp8-calibration/) changes a simpler part of the representation and takes the comparison all the way to word edits.

---

Data from the [public study](https://github.com/Hyunnicolou/fp8-kv-audio-llm/tree/68b236383ac23c06e650d5a5bce84ab27a2bb118/data) by Guo Jiaqi, Sun Ying, Wu Yue, and Guo Fengyi, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I recomputed the earlier arm counts and percentage reduction. The equal-budget, key-only results are a separate numerical diagnostic. The table includes the layer means and win counts for that control.
