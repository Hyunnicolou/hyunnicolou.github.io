---
title: "Why a Voice Assistant Keeps Talking After You Interrupt"
description: "A model can stop generating while the speaker is still playing old audio. How much of the delay can the listener actually hear?"
topic: "Speech"
tags: ["full-duplex speech", "audio", "latency"]
date: 2026-12-27
draft: false
order: 1
cover: "/images/sound-wave.webp"
dataFigure: "duplex"
---

Imagine asking a voice assistant for directions. It starts reading the route. Halfway through, you say, “Wait, I’m walking.” The assistant carries on long enough to tell you where to turn the car.

When I work on full-duplex speech systems, I care about a timestamp that is easy to miss in a server trace. When did the listener hear the last sound from the old answer?

I can find the time a generation request was cancelled in a log. I still have to account for the audio that left the model before the cancellation.

## Follow the audio to the speaker

Consider an invented example. You start talking at time zero. It takes 120 milliseconds for the system to decide that you are interrupting and deliver that decision to the player. At that instant, 40 milliseconds of audio have already been committed to the device. A further 240 milliseconds are waiting in a software queue.

If I cancel future generation and let the queue drain, the previous answer remains audible for 400 milliseconds from the start of your interruption. If I also discard the software queue, the remaining tail is 160 milliseconds.

Change the two sliders below. The values are simulated for a player with continuous playback.

<!--figure-->

The two audio buffers in this example are disjoint. I count them at the instant the decision reaches the player. Counting the buffer at the start of the interruption and adding the entire decision delay would count some of the same audio twice.

Try reducing the software queue to zero. Now clearing it saves nothing. To shorten the audible tail in this case, I’d have to look at the delay before the player reacts or the amount of sound already committed to the device.

## A late packet changes the test

The arithmetic assumes no more audio arrives after cancellation. A real network gives us another test. Imagine clearing the queue and then receiving a delayed audio packet from the interrupted answer. Can that packet put the old voice back on the speaker?

I tried this with labeled chunks in a small Python player. At cancellation, chunk `A1` from the old answer is queued and `A2` is in transit. The player receives the new answer’s first chunk, then the late packet, then the new answer’s second chunk. Here’s what each policy sends on for playback.

| What the player does | Output order |
| --- | --- |
| Cancel generation only | A1, B1, A2, B2 |
| Also clear the queue | B1, A2, B2 |
| Clear and reject stale turns | B1, B2 |

The middle row is the one I’d include in a regression test. It gets rid of `A1`, so an immediate check passes. Only later does the old answer slip back in.

## A test that catches the second ending

I repeated the test with two synthetic signals. Each A packet carries a 400 Hz tone and each B packet a 1,000 Hz tone. The player writes 16-bit PCM samples to an in-memory buffer at 16 kHz. A separate function gets only the samples. It counts cycles in each 20 ms frame to identify which signal came out.

For this test, start the clock when the player gets the cancellation. Two frames of A are already committed to the device and one is waiting in software. The B packets arrive at 0 and 40 ms. A late A packet arrives somewhere between 20 and 200 ms. Packets join the queue before each playback step. On a tie, B joins first.

<!--replay-->

At 120 ms, clearing the queue cuts the total amount of old audio from 80 to 60 ms. The last old sample still arrives at the same time under both policies. You can see why in the middle row. Two blue frames play, there’s a gap, and then the orange frame turns up on its own.

Across all ten arrival times, clearing the queue and checking the turn on arrival kept A inside the first 40 ms. That’s the limit imposed by the two frames already committed in this player.

This is a deterministic software test. It has no microphone, network or physical speaker. The detector works with these perfectly aligned tones. I’d need an output recording and a detector that tolerates clock drift and noise to make a claim about a real device.

The [Twilio Media Streams documentation](https://www.twilio.com/docs/voice/media-streams/websocket-messages#send-a-clear-message) gives a concrete example of clearing buffered audio. The [LiveKit guide to turn handling](https://docs.livekit.io/agents/logic/turns/) covers the earlier decision of when a speaker is taking the floor.

## What should the assistant remember?

There’s one more place to look for the cancelled answer. Suppose the assistant produced “Take a left on Pine Street,” but you heard only “Take a left.” If the next turn assumes you already heard the street name, a fast interruption has still left the conversation in a strange state.

I’d compare three records for the same turn. What did the model generate? What did the player acknowledge? What reached the audio output? They can disagree. Recording that disagreement makes an interruption much easier to debug.

In [Building a Full-Duplex Voice Assistant](/notes/full-duplex-speech/#deployment-ends-at-the-player), I test that last question by changing the order of five messages and checking the exact words that survive in history.

[Run the timing and ordering checks](/examples/duplex_timing.py) or [repeat the signal experiment](/examples/packet_replay.py) with Python 3.9 or later. Both scripts use only the standard library. The signal experiment prints its observations without playing sound.
