---
title: "How much should a one-word reply count?"
description: "Two batches give the same speech decoder a loss of 1.00 or 0.36. I trace the difference back to which targets share a denominator and follow the gradient to the speech projection."
topic: "Speech"
tags: ["full-duplex speech","duplex series","pretraining","fine-tuning","gradient accumulation","loss masking","LoRA"]
date: 2026-12-28
draft: false
order: 1
dataFigure: "duplexNote"
---

Take two speech recordings. The first calls for a one-token answer. The second needs nine tokens. Imagine the decoder assigns the first answer a negative log probability of 1.8 nats. On the long answer the mean is 0.2 nats per token.

I can report a training loss of **1.00** or **0.36** for exactly those predictions. Both calculations are reasonable. I want to be able to tell which one I asked the optimizer to minimize, even after the data loader starts grouping recordings by duration.

I worked on preparing speech data, pretraining and supervised fine-tuning. This example comes from a question I use to read a training pipeline. If I move a recording to another batch without changing any predictions, should its contribution to the update change?

## First locate the answer

A speech encoder converts a waveform into a sequence of vectors. A projection can change both the width of the vectors and the number of steps. Suppose a template has one audio marker, and the projection produces three vectors. The training sequence expands at the marker. The loss needs to move with it.

```text
input        ask   a   b   c   reply   y₁   y₂
target ID      ·   ·   ·   ·       ·   y₁   y₂
predicts       ·   ·   ·   ·      y₁   y₂    ·
```

The middle row is the target array before a causal shift. The bottom row describes which logits I score. I check whether the model performs that shift internally before doing it in the data collator. A double shift can still produce a finite loss. The first answer may then be supervised at a speech position.

For an instruction-tuned example I may score only the answer and a stop token. A pretraining example that asks the decoder to continue a transcript can have a much longer target span. A synthesis task can place discrete speech tokens on the target side. I write down the span separately for each task before mixing them. In the example below, the counts already include every target I intend to score.

## What changes between pretraining and instruction tuning?

One way to teach a model to listen is to give it speech and predict a transcript. For an instruction task I might give it exactly the same recording and ask for one detail. “Move the appointment from Monday to Thursday” can supply a long transcript or a short answer to “Which day did they choose?” In this illustration the recording costs the same to encode both times. Its contribution to a token-averaged objective changes with the answer.

There is a second difference I would check before interpreting a learning curve. Under teacher forcing, the decoder sees the earlier *correct* words of the transcript. A fall in loss late in the sentence can come from better use of that text history. I would inspect the first content word separately and pair examples that share the same text prefix but specify different days in the audio. Predicting the correct day in both cases is a stronger test of listening than lowering the average loss on the shared prefix.

For a run that trains only a speech projection, I would verify that its optimizer entries actually change. For supervised fine-tuning with [low-rank adapters](https://arxiv.org/abs/2106.09685), I would check the adapter updates separately. An instruction can become easier to follow while the audio contributes very little.

## Where the fivefold difference comes from

Call the sum of token losses on example i **Lᵢ** and the number of scored targets **nᵢ**. In my made-up batch both replies sum to 1.8 nats. The long one spreads them over nine predictions.

<!--figure-->

For an equal weight per reply I compute `(L₁/n₁ + L₂/n₂) / 2`. The first reply gets half of the total weight. For an equal weight per target I use `(L₁ + L₂) / (n₁ + n₂)`. The first reply gets a tenth. The coefficient on that single prediction is five times as large in the first calculation. Its gradient norm can differ for other reasons too.

The default mean in [PyTorch cross-entropy](https://docs.pytorch.org/docs/2.8/generated/torch.nn.CrossEntropyLoss.html) with unweighted class-index targets divides by the number of non-ignored targets. A frame of padding and a valid speech vector may both have ignored labels. Only one belongs in the visible context.

I tested that distinction with a [small attention layer](/examples/slot_check.py). Across two examples, all four projected speech vectors received nonzero gradients from four answer targets. When I deliberately hid the speech vectors as attention keys, zero of the four received a gradient. Those are [saved checks](/experiments/full-duplex-speech/slots.json) on a randomly initialized layer. The 1.8 and 0.2 above are illustrative.

## The batch boundary can choose for you

Suppose the one-token reply is alone in the first microbatch and the long one is alone in the second. Divide each mean loss by two and accumulate the gradients. I have just implemented equal weight per reply. Put all ten targets into one tensor and take the default mean, and I get equal weight per target.

With several replies per microbatch, averaging microbatch means can match neither objective. For example, make one batch with one short reply and another with nine short replies of the same length. A mean of those two means gives the lone reply half the weight again. This is an easy way for a duration-based sampler to alter the training objective.

For a token-weighted update I would sum the losses across the accumulation window and divide by the total count of scored targets. The [Accelerate guide to gradient accumulation](https://huggingface.co/docs/accelerate/usage_guides/gradient_accumulation) discusses this denominator. It is worth checking what scaling the framework already applies.

Here is the distributed case I use to check the algebra. Assume **W** workers, a reducer that averages gradients, and no additional division by the number of accumulation steps. Let **N** be the global target count for the whole update. Backpropagating `W × local loss sum / N` on each worker gives the gradient of the global token mean after reduction. A worker with no labels still needs to participate in the collective. If N is zero everywhere, skip the update together. Even an optimizer step with zero gradients can change weights through decay.

## What reaches the projection?

Freezing decoder parameters leaves a path through the decoder to the speech input. Wrapping the decoder forward pass in a no-gradient context can remove that path. [PyTorch’s autograd notes](https://docs.pytorch.org/docs/2.8/notes/autograd.html) distinguish the two operations. A low-rank adapter adds another set of trainable weights. A nonzero gradient there still tells me little about the projection.

My first check would hold the examples, parameters and dropout fixed. I would take a full-batch reference gradient and compare it to the accumulated gradient under two partitions, including an uneven one. I would inspect the projection separately, before gradient clipping or an optimizer step. That isolates the denominator from changes in the optimizer state.

There is a limit to what this buys. I can get exactly the intended gradient while optimizing a task that rewards simple transcription. [The next note](/notes/duplex-selection/) asks how far that objective carries into a second instruction.
