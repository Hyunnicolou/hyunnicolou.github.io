---
title: "Why I force one more token in a vLLM port"
description: "A speech placeholder can expand into several positions. I show how the first prediction can agree while the next one reads from the wrong position."
topic: "Inference"
tags: ["full-duplex speech","duplex series","vLLM","multimodal inference","prefill","KV cache","logits","padding"]
date: 2026-12-28
draft: false
order: 3
dataFigure: "duplexNote"
---

I would keep one extra token in a test of a speech model port, even if I had to cut the number of prompts in half.

Here is why. I deliberately made an indexing error in a small decoder. For both clips, the logits for the first answer agreed with an unbatched reference with a maximum absolute difference below 10⁻¹². I supplied one more token. The maximum absolute difference on the longer clip jumped to **2.45**.

I worked on adapting multimodal inference to vLLM. For this note I use a [one-layer decoder](/examples/slot_check.py) with random weights, a table of random absolute position vectors, and a vocabulary of 17. It isolates a porting mistake that a first-token check can miss. The figures describe that decoder. I didn’t benchmark a vLLM release here.

## One marker, three lengths

The text template has three items. An instruction, an audio marker and an answer marker. In one request the projected speech takes up three positions. In the other it takes one. I left-pad the batch.

```text
physical column     0    1    2    3    4
long              ask    a    b    c   reply
short               ·    ·  ask    d   reply

long position       0    1    2    3    4
short position      ·    ·    0    1    2
next position       long → 5    short → 3
```

The template length is three. The physical width is five. The two logical lengths are five and three. All three descriptions are correct, and each belongs to a different part of the program.

The [vLLM multimodal processor design](https://docs.vllm.ai/en/stable/design/mm_processing/) describes how a prompt update relates placeholders to the features that occupy them. For a speech port I want a record of the expanded span for each clip after the encoder has applied its own subsampling and padding rules. A rough conversion from milliseconds is a poor substitute for that record. A stride boundary can change the count by one.

There is another set of offsets once padding is removed. Flatten these two prompts in the order shown and the request boundaries in the packed array are `[0, 5, 8]`. The audio rows occupy half-open intervals `[1, 4)` and `[6, 7)`. The packed offset of the second reply marker is seven, its local position is two and the next position is three. If I reorder the requests, I have to move their audio features and rebuild those intervals together. All the tensor shapes can still match when I get that wrong.

## Make the reference independent

For each clip I run the toy decoder alone, with no padding and no incremental cache. I assign consecutive positions from zero. I save the final logits for the prompt, then do a full recomputation with one known answer token appended.

On the other path I prefill both prompts together, keep the keys and values, then feed the same known token for each corresponding request. If I let the paths sample their own answers, a small difference at step one could create different inputs at step two. Forcing the continuation keeps the comparison about implementation.

<!--figure-->

Each panel compares all 17 scores for the final position to the unpadded reference. I take the largest absolute difference. In this float64 example the comparison threshold is 10⁻¹⁰. I would set a tolerance separately for a lower-precision serving path.

## Three ways to read the failure

**The long row fails only after prefill.** I set both next positions to three, counting the audio marker once. Nothing touched the computation of the first logits. On the longer request, the new token receives position three while its previous tokens still carry positions zero through four. The one-vector request is a false reassurance because its template length happens to be right.

**The short row fails immediately.** I used physical column numbers as positions. That shifts the unpadded part of the short prompt two places to the right. This decoder adds a position vector, so the shift changes its inputs. In a model that depends only on relative offsets, shifting every valid position by a constant can leave attention scores unchanged. I would still test a discontinuity at the cache boundary.

**The short row fails for another reason.** I allow attention to padding. Even padding made of zeros can steal probability mass in a softmax if its keys are visible. In this particular model the position vectors also make the padded states nonzero. Looking only at which row failed cannot distinguish these last two cases. I would inspect both the key mask and the positions.

## How much agreement is enough?

In a [separate fit on real clips](/experiments/full-duplex-speech/batch-audit.json), 32 recordings and two instructions gave 64 decisions. Batch and singleton agreed on every top choice. The largest absolute logit difference was about 2.38 × 10⁻⁶. Only 29 copy answers and 30 opposite answers were correct.

There is a useful sufficient condition for preserving the top choice. If each score changes by at most ε, the leader can lose ε as the runner-up gains ε. A reference margin greater than 2ε guarantees the same winner. At the observed maximum the threshold is about 4.77 × 10⁻⁶. The saved summary lacks individual margins. I can report the agreement I observed, and I cannot count how many decisions passed that stronger certificate.

For a real port I would repeat the comparison at both sides of a feature-length boundary, swap the batch order, then let one request finish and insert a new one. A bug that follows a batch slot points somewhere different from one that follows a recording. I would also change the audio without changing the text. [A cache test with identical token IDs](/notes/same-tokens-different-speech/) shows why I include that last case.

Once these checks hold, I can ask [where the saved work appears on the timeline](/notes/duplex-latency/). A correct cache hit can leave the first answer just as late.

[Position test results](/experiments/full-duplex-speech/slots.json) · [Balanced batch check](/examples/batch_audit.py) · [Prefix caching in vLLM](https://docs.vllm.ai/en/stable/design/prefix_caching/)
