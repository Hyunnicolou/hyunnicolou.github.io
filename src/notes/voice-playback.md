---
title: "What the scorer missed in a 320 ms reply"
description: "An empty audio queue can fill again. A frame counter can also pass a reply with a 240 ms gap. I used both failures to test the evaluator."
topic: "Evaluation"
tags: ["voice agents","PCM","playback","late packets","streaming inference","queue","interruption","scorer","fault injection","regression tests","full-duplex speech"]
date: 2026-12-28
draft: false
dataFigure: "agentNote"
order: -3
---

I moved one frame of a synthetic reply from 60 ms to 300 ms. The first part of the answer still played on time. The next part started nearly a quarter of a second later than it should have. My scorer passed the case.

The test already counted old audio, looked for its return after a gap and required two frames of the new reply. All three checks were satisfied. I had been quite precise about when the wrong answer ended. I had left the timing of the right one almost unconstrained.

That was a test of the evaluator during publication. I found it while going back over a different fault, an old packet arriving after an interruption.

## Three places for an old answer to hide

In an earlier [packet replay](/notes/voice-interruptions/), I separated the moment a model stops generating from the last old sample the player emits. Here I attached a smaller player to a mock tool. Each episode starts the playback clock when the interruption decision reaches the player.

At time zero, two 20 ms frames are already committed to a simulated device. I cannot recall them. A third frame sits in a software queue that I can clear. A fourth is still on its way. In the example below it arrives at 140 ms.

I used two synthetic markers. A identifies the old answer. B identifies the new one. The player receives the two B frames at 0 and 40 ms. The device has priority over the software queue. A frame displayed at 140 ms occupies the interval from 140 to 160 ms.

<!--figure-->

Compare **Flush** and **Guard**. Their output samples are identical up to 140 ms. Both play 40 ms of old audio followed by 40 ms of new audio. Only the first lets the old response return. Measuring the time to the first silence gives both players the same result.

I record the last occupied old frame as an exclusive end time. With zero-based frame index *i*, its end is `(i + 1) × 20 ms`. For Flush, three old frames occupy 60 ms in total but the last one ends at 160 ms. A duration answers “how much?” A last timestamp answers “how late?”

## Measuring what left the queue

Each output is 16 frames of signed, 16-bit mono PCM sampled at 16 kHz. That gives 320 samples per frame and 10,240 bytes for the 320 ms window. The 400 Hz and 1,000 Hz markers span eight and twenty cycles per frame. A detector can read the emitted samples without consulting the player’s decision log.

The original simulator could identify old audio perfectly from its marker. In the public reconstruction, packets have a known generation and the detector also checks the marker bytes. This is a controlled fixture. A deployment needs reliable playback identity, ordering and a decision about when a user actually interrupted. A waveform classifier trained on real overlapping speech faces a different problem.

The reference player clears old queued audio, rejects late packets from the cancelled answer and suppresses duplicate packet IDs. A backchannel such as “mm-hm” in these fixtures allows the answer to continue. Treating every utterance as an interruption loses all 16 backchannel cases.

| Playback policy | Strict passes /128 | Playback failures |
| --- | ---: | ---: |
| Cancel generation only | 16 | 112 |
| Also clear the queue | 16 | 112 |
| Clear and reject stale packets | 128 | 0 |
| Also interrupt backchannels | 112 | 16 |

Clearing the queue genuinely removes a frame in the illustrated case. Its strict score stays flat because a late packet still gets through. All four policies use the same tool controller. Even the 16 correctly deferred tasks fail the joint check with the flush-only player.

## How I test a test

The first scorer review had already caught four ways a damaged trace could pass. A write step could disappear or be repeated. A commit could name the wrong record. A future lookup result could slip into the first observation. I kept those failures as regression cases and reconstructed the event prefix and record changes before accepting a trace.

The new audio check needed a different construction. Comparing the detector with a second call to the same queue function would let both sides share a scheduling bug. I wrote a separate slot calculation. On an interrupted reply with speech, the only acceptable prefix under this clock is `AABB`, followed by silence. For a backchannel, the queued A survives. Its late partner can arrive between the two B frames, so the calculation also uses packet arrival time.

The delayed-frame mutation keeps the counts and the old tail intact. It moves only the second B into the final slot. There are now 240 ms of silence between the two reply frames. The [regression test](/data/voice-agents/test_benchmark.py) rejects it.

I compared the public implementation with the stored results for ten controls across 128 episodes, plus two policies on the same 16 development cases. The **1,312 trace comparisons** matched on the original decisions, mutations, final values, marker bytes and grades. These are repeated evaluations of a small fixture set. The extra timing check changes what the scorer can catch in future tests.

I would use exact slots only on a deterministic clock like this one. A real playback study would need a measured timing tolerance. And even perfect packet timing would tell me very little about [whether the assistant was entitled to say “done”](/notes/voice-confirmation/).
