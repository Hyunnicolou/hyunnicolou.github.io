---
title: "What should a voice assistant remember after I interrupt it?"
description: "A voice stops, a late packet arrives and a word returns. I trace what the server can safely keep when the player, synthesizer and model disagree."
topic: "Speech"
tags: ["full-duplex speech","duplex series","interruption","playback","streaming deployment","barge-in","WebSocket","conversation history","asyncio"]
date: 2026-12-28
draft: false
order: 7
dataFigure: "duplexNote"
---

“The train leaves at six / from platform four / on the east side.”

Suppose the user interrupts halfway through the last phrase. The language model has finished the sentence. The synthesizer has returned all the audio. The player has finished two phrases. Which version should I put in the next prompt?

The tempting answer is the text I already have. That creates a hard-to-diagnose failure a turn later. When the user asks “Which side?”, the assistant may think it has already told them.

I worked on asynchronous voice services, streaming replies and interruption handling. Here is the protocol I would use to reason about this case. It combines two [public examples](/notes/voice-interruptions/) with a worked example of a cut inside a phrase. The examples isolate different failures.

## First stop the old sound

In a duplex session, the microphone can remain active during playback. A detector may signal speech before the dialogue policy has decided whether the user wants the assistant to stop. I take that decision as given here. Time zero in the [packet replay](/examples/packet_replay.py) is cancellation, so none of the following numbers includes detection time.

At that instant the device owns 40 ms of answer A. One 20 ms packet is waiting in software. Another is in flight and arrives at 200 ms. The new answer B has packets ready at zero and 40 ms. The toy player consumes 20 ms per tick. Arrivals are handled before the tick.

<!--figure-->

With a queue clear, A seems to stop at 40 ms. B plays. Then A comes back at 200 ms. Only 60 ms of A played after cancellation, yet its last sample ends at 220 ms. If I monitored only the first stop, both clearing the queue and checking the turn number would score 40 ms.

The full [30-row trace](/packet-replay.csv) varies when the old packet arrives. A useful deployment metric is the last old sample, together with the total old audio duration and the fraction of turns in which it returns after another sound. A timeout on the generator gives me none of these.

## The check belongs at the last reversible step

I would give each reply an identity scoped to a session and a generation. When the user takes the floor, advance the generation and stop accepting audio for the old one. Request cancellation from the generator and synthesizer, and clear the old software buffers.

Cancellation is cooperative in many runtimes. In [Python’s task API](https://docs.python.org/3/library/asyncio-task.html#asyncio.Task.cancel), a coroutine can clean up or even suppress cancellation. An earlier response can also be in a transport buffer after the producer has exited.

There is a race even if I check the generation when a packet enters the queue. A player could take a packet, suspend while waiting for output space, and resume after the cut. I would make the generation check and handoff to the device part of the same serialized output operation. A cut has to be ordered relative to that operation. Anything the device has already accepted belongs to a separate accounting problem.

On reconnection I would also change the session incarnation. A reused turn number must never let an old socket write into the new stream. This is a proposed design. The small replay above has just two answers and no reconnect.

The listening path needs the same cut. If I keep a playback reference, I would tap it downstream of the final turn check, after deciding which samples survived. In this trace the two A packets already in the device still belong in that reference. The late A packet that the guard rejected does not. Otherwise the system can try to subtract a sound it never played. Rate conversion, device delay and room acoustics still need their own alignment.

## Then decide what to remember

For a worked example, give the player a mono output clock at 24 kHz. Phrase endings fall at sample offsets 4,800, 9,600 and 14,400. I use exclusive end offsets. A cut reports a contiguous rendered prefix of 10,800 samples, or 450 ms.

The first two phrases are complete. Another 1,200 samples, or 50 ms, come from the third. I can carry forward these two facts separately.

- The confirmed text ends at “from platform four.”
- Playback entered a third phrase and stopped before its end.

I would preserve the interruption in the dialogue state and leave “on the east side” out of the confirmed assistant text. The listener may have heard a fragment. A rendered sample count is evidence about the output path, and the player cannot tell me what the person understood.

If packet three arrives before packet two, the largest packet number is three and the contiguous prefix may still end at one. A cumulative receipt is useful only when the player itself can vouch for every earlier sample in the interval. With a gap I would keep the lower bound and record uncertainty.

## What happens when receipts overtake one another?

I wrote a [small ordering check](/examples/turn_commit.py) in which two sessions both use turn one. Session A starts with one rendered unit. A generator completion and a returned marker point to three, an old progress receipt says one, and the authoritative cut says two. One progress message for session B arrives among them.

Five events have 120 delivery orders. I then added a second A progress receipt at two, giving 720 orders. Here is what the [saved results](/experiments/full-duplex-speech/history.json) say.

| Rule | Wrong or rejected, 5 events | Wrong or rejected, 6 events |
| --- | ---: | ---: |
| Last event wins | 90 / 120 | 432 / 720 |
| Last player position wins | 60 / 120 | 240 / 720 |
| Reject out-of-order progress | 0 / 120 | 120 / 720 |
| Freeze at the cut | 0 / 120 | 0 / 720 |

The last rule takes the maximum of **cumulative** progress receipts while the turn is open. The cut carries the final contiguous boundary. Once applied, it advances the turn and ignores stale messages. In the six-event case, the strict progress rule fails when the receipt at two arrives before the one at one and both precede the cut. That is one of the six orders of those three messages, or 120 of 720.

A returned marker deserves special care. [Twilio’s media stream protocol](https://www.twilio.com/docs/voice/media-streams/websocket-messages#send-a-clear-message) can return marks when a buffer is cleared. I would check the transport contract before treating a marker as proof of playback.

The permutation counts give every delivery order one vote. They say nothing about how often a network produces each order. The check also assumes a trustworthy cut eventually arrives. If a connection vanishes first, I would keep the last confirmed prefix, mark the remainder uncertain and let the next answer repeat essential information.

The test I care about at the end of this chain is a follow-up question. Ask “Which side?” after the cut. The assistant should be able to answer without insisting it already did.

[Series overview](/duplex/) · [Role-swap audio](/notes/full-duplex-speech/#mixture) · [Check the saved counts](/duplex/#evidence)
