---
title: "Can Two Speech Prompts Share a KV Cache?"
description: "I held the text and the audio marker fixed, changed the vectors behind the marker and tested what a fresh token could read from the old cache."
topic: "Inference"
tags: ["KV cache", "multimodal inference", "looped transformers", "public experiment"]
date: 2026-12-27
draft: false
order: 4
---

Two prompts arrive with the same token IDs. Both have one audio marker. Both expand that marker to four vectors. The inference server has a cached prefix for the first request. Can it use that prefix for the second?

I wanted a test that would catch a bad cache hit even when the next token looked fine. I also wanted a case where two different computation paths could safely share a prefix. Rejecting every hit would make the first test too easy.

[Lab question and protocol](/experiments/prefix-identity-v1/plan.json) · [Code](/examples/prefix_identity.py) · [Measurements](/experiments/prefix-identity-v1/results.json)

## Two policies that leave the same trace

A [preprint by Mengqi Li and Xiao Li](https://arxiv.org/abs/2612.41143v1) gave me a useful pair of controls. In their setting a looped transformer applies the same layers several times to each token. On each pass, attention needs keys and values from previous positions. It also computes a fresh key and value for the current position.

I used their [read convention and prefix classes](https://arxiv.org/html/2612.41143v1) in a small model with four passes. A four-digit code says which pass supplies the history at each step. For example, `1131` reads earlier positions from the first pass, then the first again, then the third, then the first.

Compare `1131` with `1133`. Both need to keep only the writes from passes one and three. They make exactly the same reads up to the end of pass three. When pass four makes a different read, it can change what the model predicts immediately. Both saved writes are already complete.

Now try `1113`. It retains those same two passes. But on pass three it reads from pass one. In the first layer that read comes after the current key and value have been computed. In the second layer the read has already affected the incoming hidden state, so the saved third-pass key and value can differ. A single-layer toy could miss this distinction.

For this fixed two-source setting, the first saved pass has to be 1. Call the other one `j`. Up to pass `j − 1` only source 1 is available. The choice on pass `j` determines the rest of the saved prefix. That leaves five groups across eleven schedules.

| Saved pass j | Read on pass j | Schedules |
| ---: | ---: | --- |
| 2 | 1 | 1112, 1121, 1122 |
| 2 | 2 | 1211, 1212, 1221, 1222 |
| 3 | 1 | 1113 |
| 3 | 3 | 1131, 1133 |
| 4 | 4 | 1114 |

The argument assumes that every computation starts with the same input vectors at the same positions. An audio marker gives me a way to break just that assumption.

## Change the input behind the marker

I built an untrained, two-layer attention model in NumPy. I reserved ID 3 for audio and expanded it to a sequence of continuous vectors. The model sees absolute positions after expansion. The vectors are random stand-ins for encoder outputs. There is no recognizer or recorded speech in this test.

```text
Visible prefix     1   u   3           v   2
Original           1   u   a b c d     v   2
Replacement        1   u   e f g h     v   2
Forced suffix                                  w x y z
```

For the cold reference I ran `1131` over the original prefix and four fixed tokens. Then I built just the prefix with a donor policy and handed its cache to `1131`. I forced the same four tokens in the same positions in every branch. Letting the model sample its own next token would mix a cache error with a change in the next input.

The **first probe** is the vector of 32 logits *after* the first forced token. The donor’s immediate prediction at the end of the prefix is a different measurement.

## How many requests changed?

I used 8 random weight draws with 24 requests per draw. Each draw has eight requests at each of two, four and six audio slots. A mismatch means at least one of the 32 logits differs by more than `1e-9` in float64. A flip means that the index of the largest logit changed.

I chose the comparison between the first two rows in advance. With a compatible writer, replacing the vectors changed the first-probe mismatch count from **0 to 192 out of 192**, a difference of +100.00 percentage points. The visible IDs, lengths and writer class were identical. Reusing the wrong continuous inputs was enough to change a logit on a new token.

| Writer | Slots | First mismatch | First flip | Later mismatch |
| --- | --- | ---: | ---: | ---: |
| 1133 | Same | 0 | 0 | 0 |
| 1133 | New | 192 | 89 | 192 |
| 1113 | Same | 192 | 4 | 192 |
| 1113 | New | 192 | 87 | 192 |

“New” means new values at the original slot positions. The last column counts each request once if any of probes two through four differs. Under `1133`, substituting new vectors flipped the first choice in 89 requests. Under `1113`, even keeping the original vectors gave 4 first-choice flips. Those are changes in a random model’s decision. It has no ground-truth label to get right.

### The last prediction is a separate output

The next table compares the donor’s final prefix prediction with the receiver’s cold prediction at that same position. The last column goes one step further. It reports the largest absolute first-probe logit difference across all requests, rounded to three significant figures.

| Writer | Slots | End mismatch | End flip | First max |
| --- | --- | ---: | ---: | ---: |
| 1133 | Same | 192 | 39 | 3.22e-15 |
| 1133 | New | 192 | 119 | 4.28 |
| 1113 | Same | 192 | 17 | 0.129 |
| 1113 | New | 192 | 119 | 4.29 |

The matched `1133` donor had 192 terminal mismatches. Once the receiver consumed the next fixed token, it had 0 mismatches. A server that also stores the final logits has another decision to make. Sharing the saved keys and values does not give permission to return the donor’s last prediction.

## Checks I’d keep in a serving test

I split `1131` at the same boundary and resumed it from its own cache. It agreed with the cold run on every request at every probe. The largest absolute difference was 3.22e-15.

I also compared both saved caches for all eleven schedules on each original prefix. Out of 1,920 same-class schedule pairs across requests, 0 exceeded the tolerance. For the 2,688 cross-class pairs with the same retained pass numbers, 2,688 did. The other 5,952 pairs used different pass numbers. I counted them separately without comparing their contents.

I’d use a cache key that distinguishes the actual expanded input, its positions, preprocessing and model revisions, and the computations that produced the stored state. I’d test the key by keeping the serialized prompt fixed while changing only the audio. I’d also test a pair of compatible writers to catch unnecessary misses.

The original question in my research queue included tail latency. This test addresses the correctness part only. I would need a serving workload, an actual audio model, cache-hit measurements and controlled concurrency to answer the timing question. The 192 requests share weights within each draw. The counts describe a constructed example and give no estimate of how often a production system returns a bad hit.

## Run both implementations

Use Python 3.12 and NumPy 2.2.6 with the [standalone script](/examples/prefix_identity.py). It needs no weights or external data.

```sh
python prefix_identity.py --seed 20261227 --method sequence
python prefix_identity.py --seed 20261227 --method token
```

One path processes the causal matrix a pass at a time. The other steps through positions and maintains history. They share the generated inputs, weights and counting logic. I required identical event counts and agreement to `1e-10` absolute tolerance on the maximum errors. Both paths passed. The [complete output](/experiments/prefix-identity-v1/results.json) gives each probe separately.

---

Research log · I used AI help to find the paper, formulate the question, write the two implementations and review the results. The prefix grouping comes from Li and Li. The continuous-input intervention is my own test. The measurements use a small synthetic model and do not reproduce the paper’s trained-model or serving benchmarks.
