---
title: "Can attention drift predict a bad transcript?"
description: "A rotary embedding experiment gave me two different answers to the same attribution question. The missing control was the order of the comparison."
author: "Jiaqi Guo"
topic: "Inference"
tags: ["FP8","audio inference","H100","FA3","FlashAttention","Qwen2-Audio","Voxtral","RoPE","GQA","theta","ablation"]
draft: false
date: 2026-12-28
order: 14
dataFigure: "fp8Note"
---

How much of the gap between two models comes from the base frequency of their rotary embeddings? I can get 69% from our public data. I can also get 49% from exactly the same four numbers.

I find both calculations useful. The 20 percentage points between them tell me how much work the order of the comparison is doing.

## What I can observe at an attention layer

In a prefill pass, the model turns audio and text into queries, keys and values. For a fixed input I can capture those tensors and replay attention with a different precision choice. A measure of drift is the size of the change in attention output relative to the size of the BF16 output.

```text
drift = ‖output_variant − output_BF16‖₂ / ‖output_BF16‖₂
```

In a probe on 20 LibriSpeech utterances, our [FlashAttention-3](https://arxiv.org/abs/2407.08608) replay with FP8 inputs gave a mean relative deviation of 0.068635 for Voxtral. The archived storage-rounding reference was 0.026220. For Qwen2-Audio the corresponding numbers were 0.042853 and 0.026523.

It’s tempting to subtract the smaller value from the larger and label the remainder “compute error.” I wouldn’t do that. The FA3 path also quantized queries. The run notes label the storage control as a key round trip. That label leaves me unable to verify that it used the same output tensor and denominator as the attention replay. Even for two perturbations of the same output, subtracting their norms doesn’t isolate the norm of the difference.

We obtained usable activation comparisons for only two of the four models. Attempts to capture Phi-4-Multimodal and Qwen3-Omni in that setup didn’t yield equivalent measurements. I’ve left those cells empty. A configuration file can tell us the base frequency. It can’t supply the missing drift.

## A crossover on saved activations

[Rotary position embeddings](https://arxiv.org/abs/2104.09864) rotate pairs of query and key coordinates as a function of position. In the crossover we took each model’s pre-rotation activations, changed the rotation base, and compared the two precision paths under the same rotation. This changes a local calculation. It never asks a model trained with a new base to transcribe speech.

The crossover used 12 inputs at three layer indices per model. Here are the means of those 36 observations in each cell.

| Activations | Base 10⁴ | Base 10⁸ |
| --- | ---: | ---: |
| Qwen2-Audio | 0.043454 | 0.052512 |
| Voxtral | 0.049209 | 0.061971 |

The diagonal gap is 0.061971 − 0.043454 = 0.018517. Start at Qwen2-Audio with the smaller base. There are two paths to the opposite corner.

<!--figure-->

The effect of changing the base is 0.009058 on Qwen2-Audio activations and 0.012762 on Voxtral activations. Their difference, 0.003704, is the interaction in this table. Giving all of it to the rotation change raises the share from 48.9% to 68.9%. Averaging the two paths gives 58.9%. That last number is a symmetric convention I calculated for this note. It has no special claim to being the fraction of transcription errors explained by RoPE.

## Three checks that narrowed the claim

I checked a separate Voxtral sweep with 20 inputs and five layers. Mean drift went from 0.051215 at 10⁴ **down** to 0.050026 at 10⁶, then up to 0.064960 at 10⁸. The endpoints concealed a nonmonotone step.

I also looked at an attempt to expand grouped KV heads explicitly. All 15 saved pairs gave identical drift to the recorded precision. Duplicating the same heads changes the representation of sharing while leaving their values intact. It’s a poor substitute for training a model with independent heads.

Finally, could I identify bad transcripts ahead of time? In a selected set of 32 flagged outputs and 40 comparison cases, a Mann–Whitney test on mean drift gave p = 0.084. Trying seven summaries including peaks produced a smallest false-discovery-rate adjusted p of 0.081. A separate four-way band analysis did find a low-frequency association (adjusted p = 0.027). Each adjustment covered only its own family of comparisons. We had already selected examples by their outcomes and explored several metrics.

I’d need a rule fixed before seeing fresh transcripts to measure how often it catches a real failure or raises a false alarm. The association was enough to motivate a more direct question. [If I can keep only a quarter of the key channels at higher precision, which ones should I choose?](/notes/fp8-keys/)

---

Data from the [public study](https://github.com/Hyunnicolou/fp8-kv-audio-llm/tree/68b236383ac23c06e650d5a5bce84ab27a2bb118/data) by Guo Jiaqi, Sun Ying, Wu Yue, and Guo Fengyi, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I recalculated both paths through the [crossover](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/data/experiment_data/mechanism/theta_model_crossover.json), checked the [head expansion](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/data/experiment_data/mechanism/residual_decomposition.json) and [band comparison](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/data/experiment_data/mechanism/lowfreq_catastrophic.json), and added the intermediate-base and unsuccessful selection checks from the experiment records.
