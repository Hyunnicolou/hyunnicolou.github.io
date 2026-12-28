---
title: "When can a voice start reading a number?"
description: "A text stream ends for a moment at “The distance is 1”. I follow a possible revision through text normalization, acoustic tokens and a streaming vocoder."
topic: "Speech"
tags: ["full-duplex speech","duplex series","text to speech","TTS","normalization","speaker embeddings","chunking","vocoder"]
date: 2026-12-28
draft: false
order: 5
dataFigure: "duplexNote"
---

The text arrives in pieces. The first piece says “The distance is 1”. One more piece could complete “The distance is 1 mile.” A different piece could give us “The distance is 12 miles.”

Once the voice has said “one,” there is no way to append a sound that turns it into “twelve.”

I worked on text cleaning, discrete speech tokens and speaker representations for speech synthesis. Later, working with streaming output, I kept coming back to the difference between text that has arrived and text that is ready to say. A fast generator makes that distinction more visible.

## The first boundary is linguistic

On a completed sentence, a text normalizer can turn numbers, units and abbreviations into words. On a stream, applying the same normalizer to every growing prefix can revise something it has already emitted. An end-of-chunk marker coming from the network says nothing about whether the number has ended.

For the distance example, I would hold the incomplete numeral. “The distance is” is a candidate to release. It might still sound awkward on its own because the word that follows changes the rhythm. The decision to release a prefix has at least two costs. Waiting can add silence. Speaking early can lock in a reading or a prosodic break that the rest of the sentence cannot repair.

I like a simple test of a streaming normalizer. Take one completed text and cut it in several places, including inside the numeral. Append the next piece and record every spoken word the normalizer committed. For each split I should be able to reconcile that sequence with the final reading. I would also keep a pair of competing endings, one for a mile and one for twelve miles. Testing only one completed text can let a lucky guess pass.

## From a word to a waveform

One architecture I find useful to reason about predicts discrete speech tokens conditioned on text. A second stage turns a sequence of tokens into acoustic features, and a vocoder renders waveform samples. A speaker representation can condition the synthesis path. [CosyVoice 2](https://arxiv.org/abs/2412.10117) describes a concrete streaming design. The timing exercise here uses a simpler hypothetical pipeline.

One of my jobs on the synthesis side was preparing the training text and discrete speech tokens and linking them to speaker representations. I also checked the reverse direction. Starting with text, could I get the model to produce tokens that decoded into intelligible speech? I find that round trip much more informative when I can put a second route beside it.

For a recording cleared for that purpose, I would first extract tokens from the recording and decode those with fixed speaker conditioning. That tells me how much the representation and reconstruction path can preserve. Then I would replace just the extracted tokens with tokens predicted from the transcript. If a syllable is missing in both, I would start by checking the tokenizer and reconstruction. If only the predicted route drops it, I would inspect text normalization, the predicted durations and early stopping before changing the vocoder. The routes can differ in several ways, so this is a way to order the investigation.

I would keep three intermediate records for debugging with approved test material.

1. The normalized text and the part already committed to speech. A wrong expansion of a number is visible here.
2. The token intervals handed to the acoustic decoder, including any right context. When comparing chunked and full decoding I would hold the tokens and speaker conditioning fixed.
3. The sample interval emitted for each block. An overlap used for context can appear twice in a decoder input and should still be counted once at output.

There is a useful reason to keep those records separate. If I regenerate tokens every time I change the chunk size, the two waveforms can differ before the vocoder ever sees them. I have lost the ability to localize a click to the seam.

## A buffer you can calculate by hand

Imagine a decoder with one acoustic frame every 20 ms at 24 kHz. Each frame advances the output by 480 samples. Four new frames make one 80 ms block of 1,920 samples. If I require two frames of future context to finalize a block, those frames add 40 ms of *audio context*. They contribute no extra output to that block. A generator running faster than real time may supply them in much less than 40 ms of wall time.

Now suppose three complete, playable blocks become available at 90, 220 and 270 ms after the request. Those are invented arrival times. The first block can start at 90 ms. Should it?

<!--figure-->

A start at 90 ms uses up the first block by 170 ms. The second arrives 50 ms too late. With a start at 140 ms, the first block runs exactly to 220 ms and the third is already waiting when the second finishes.

For equal block duration **D**, index the blocks from zero. If block i is ready at **rᵢ**, the earliest uninterrupted start for this *known* trace is

```text
maxᵢ (rᵢ − iD) = max(90, 220 − 80, 270 − 160)
                = 140 ms
```

That 140 ms is an answer I can compute in hindsight. At the first arrival I do not yet know when the second block will be ready. For an online policy I would estimate the distribution of required start delays on separate traces, then measure gaps and start times on held-out conversations. A single average synthesis rate misses the gap entirely.

## The cost of keeping sound in reserve

An assistant may need to stop mid-sentence. Keeping 100 ms of prepared audio in a software queue that I can empty has different consequences from writing it all to a device that cannot recall it. I would measure these two depths separately. I also need the player to report which portion it actually emitted.

For the seam test I would align the output sample intervals from the full and chunked paths. Compare a short window around each join with equally long windows away from joins. A broad mismatch suggests conditioning or context changed. A localized error makes overlap, trimming and vocoder state the first places I would inspect. Waveform agreement alone cannot certify natural rhythm. That needs listening to complete phrases under a stated protocol.

This is the point where synthesis becomes part of listening again. A duplex system can use the output as a reference for what the microphone is picking up. A reference built from generated audio can contain a block the player never emitted. In the [role-swap test](/notes/duplex-roles/), even the right waveform at the wrong time makes the other voice surprisingly easy to repeat.
