---
title: "Half the work, the same wait for speech"
description: "Reusing a speech vector saves millions of operations on two instructions. I draw the timeline for the person waiting to hear the first answer."
topic: "Inference"
tags: ["full-duplex speech","duplex series","streaming inference","latency","scheduling","KV cache","vLLM","throughput"]
date: 2026-12-28
draft: false
order: 4
dataFigure: "duplexNote"
---

I saved 6,043,136 multiply–accumulates by computing a speech representation once and using it twice. The person waiting for the first response could reasonably ask when they get any of that time back.

In the simplest schedule, they don’t. Every operation I removed belonged to the second request.

I led work on streaming inference and service deployment for voice interaction. This is how I separate a useful reduction in compute from a change a listener might notice. The operation counts come from [a public shape check](/experiments/full-duplex-speech/work.json). The timings below are a worked example with invented numbers.

## Where the arithmetic goes

The small model in my [alignment test](/notes/duplex-selection/) reads one speech vector, then an instruction. I ask two questions about the same clip. I can encode it twice, share the projected vector, or share the state after the reader has consumed that vector.

The input has 98 frames and 48 feature channels. Four convolution layers produce 98, 49, 25 and 13 output steps respectively. For a width-five convolution, each output step costs five times the input channels times the output channels in dense multiply–accumulates (MACs). The first layer alone takes `98 × 5 × 48 × 80 = 1,881,600`.

| Per clip, two questions | Dense MACs | Saved vs. previous row |
| --- | ---: | ---: |
| Encode twice | 12,133,120 | — |
| Share the vector | 6,089,984 | 6,043,136 |
| Share the reader state too | 6,078,464 | 11,520 |

Across all four convolutions I count 6,039,040 MACs for one pass. The projection adds 4,096. Together they explain the entire saving in row two, about 49.8% of the original total. Row three saves one recurrent step, `3 × 48 × (32 + 48)`. If maintaining another cache made this system harder to operate, I would want to measure its effect before taking on that complexity.

The [counting program](/examples/work_count.py) checked layer shapes with hooks and independently counted from the layer dimensions. It used synthetic inputs and randomly initialized weights. The paths produced exactly equal logits in that check. The counts exclude feature extraction, normalization, memory movement and scheduling. They do not predict a proportional change in runtime.

## Put a clock on the first request

Consider two requests ready at time zero. They refer to the same completed clip. A single worker handles their encoding and decoding in order. It needs 40 ms to encode a clip and 10 ms to produce the text needed for a first phrase. A separate output path takes 60 ms from that point to the first audible sample and can overlap work on the second request.

I assume a free cache lookup. I also assume the two replies go to independent outputs. Otherwise the first reply might have to finish playing before the second could start.

<!--figure-->

By the time the second request can reuse anything, the first has already left the worker. The first sound arrives at 110 ms either way. The second moves from 160 to 120 ms. If the worker waits an extra 20 ms up front to form a batch and nothing else gets faster, the first sound moves to 130 ms. The average of the two start times then returns to 135 ms, exactly the baseline average. The two listeners had different experiences.

A busy service gives the first listener another way to benefit. Avoided work on *previous* requests can shorten the queue they join. That is a claim about how requests arrive and compete. I would need an arrival trace to put a number on it.

## Reuse depends on what the encoder has seen

In the example the clip is complete. A streaming encoder with right context can revise its most recent frames as new samples arrive. Caching the entire current output and appending the next block would quietly preserve stale vectors.

I would ask the encoder for the last stable frame. For a simple model that needs two future frames, the last two available frames might be provisional. If normalization uses statistics over the entire growing utterance, even earlier frames can move. In that case a fixed two-frame exclusion has no justification.

The same question comes up again in a language model. [PagedAttention](https://arxiv.org/abs/2309.06180) addresses how to store and share cached attention state. My small example uses a recurrent state. The analogy stops at the dependency on a shared prefix. A reusable language-model prefix also depends on the sequence order, positions, preprocessing and actual acoustic content. I check it with [a deliberately wrong cache hit](/notes/same-tokens-different-speech/).

## What I would measure on a deployment

I would record the final input sample used for the decision, admission to the inference worker, the first usable text span, the first decodable audio block and the first sample handed to the output device. Measuring acoustic onset needs an additional observation at the speaker. Timestamps from separate machines need a clock mapping with an error estimate.

For the comparison I would replay the same arrival schedule, including cancellations, and keep the input-length mix fixed. I would report the distribution of first-sound times for completed requests alongside the number that never reached first sound. Dropping slow requests through cancellation can make a percentile look better while more people give up.

In my [short-audio FP8 study](/notes/fp8-voxtral/), extra KV capacity raised a different question. Did the workload ever ask for the capacity it had gained? For voice, the parallel question is which listener was still waiting when the saved work would have run.
