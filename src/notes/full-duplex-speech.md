---
title: "Building a Full-Duplex Voice Assistant"
description: "I swapped two speakers without changing a single microphone sample. That puzzle led me to test speech training, cross-modal alignment, cached inference and the playback queue."
topic: "Speech"
tags: ["full-duplex speech", "cross-modal alignment", "model training", "vLLM", "streaming inference"]
date: 2026-12-27
draft: false
featured: true
order: 0
cover: "/images/sound-wave.webp"
dataFigure: "speechlab"
---

The assistant says “up” just as you say “down.” Now swap the speakers. With a simple mixer, I can make the microphone recording identical in both conversations, down to the last sample. The correct answer changes.

I tried this with 392 pairs of different words. To earn a point, my recognizer had to identify the person’s word correctly **in both directions**. With an exact copy of the playback signal it solved 89.6% of the pairs, averaged over three training seeds. When I delayed that copy by 10 ms, it solved 1.0%. That 10 ms is a synchronization error. Both versions saw the full second of audio before making a prediction.

[Listen to the two versions](#mixture). Then consider where you would look for the fault. Could a model trained on the wrong objective make the same mistake? Could a correct model see the wrong audio in a batch? What happens if the assistant thinks a word has played when the user never heard it?

I helped prepare speech data and worked on pretraining, supervised fine-tuning and speech–text alignment. I then led work on streaming inference and service deployment for full-duplex voice interaction. I adapted a multimodal model to vLLM. I also worked on speech synthesis, translation and cascaded voice pipelines. Those projects gave me different views of the same conversation.

Here I use *full duplex* to mean the service can receive speech while it plays a reply and can act on an interruption. Jointly modeling two continuous streams of audio is a separate architectural choice. [Moshi](https://arxiv.org/abs/2410.00037), for example, represents the assistant and user on parallel streams. A service built from separate recognizers, generators and synthesizers also has to decide who has the floor.

I built small experiments for this article to isolate decisions I faced in that work. I used public recordings and synthetic inputs throughout. The architecture, numbers and code below belong to those experiments.

<div class="article-links" role="navigation" aria-label="In this article"><a href="#what-gets-a-gradient">Training</a><a href="#does-the-decoder-read-speech-as-language">Alignment</a><a href="#where-a-fast-implementation-can-change-the-answer">Inference</a><a href="#mixture">Role swap</a><a href="#deployment-ends-at-the-player">Deployment</a><a href="#run-the-experiments">Reproduce</a></div>

## What gets a gradient?

On the synthesis side, I worked on cleaning text, preparing discrete speech tokens and associating speech with speaker representations. One small test was particularly useful. Starting from text, could I get the model to generate acoustic tokens and turn those tokens back into intelligible sound? That test exercises both sides of a representation that otherwise looks like a list of integers.

On the listening side the direction is reversed. A speech encoder produces many vectors for one utterance. A projection maps them into a space the text model can read. The input template may contain a single audio marker, yet the projected sequence can occupy many positions.

When I worked on supervised fine-tuning, including [low-rank adaptation](https://arxiv.org/abs/2106.09685), I had to keep two questions separate. Which parameters can the optimizer change? Which predictions contribute to the loss? A frozen decoder can still carry gradients back to a trainable speech projection. Running the entire decoder under a no-gradient context would interrupt that path.

Here is the smallest example I use to check the indexing. Two clips expand to three speech vectors and one speech vector. I pad the shorter example on the left. The symbols `a`, `b` and `c` stand for projected vectors. The answer has two tokens.

```text
long       ask   a    b    c   reply   y1   y2
short      pad  pad  ask   a   reply   y1   y2
targets     ·    ·    ·    ·     ·     y1   y2
```

The logit at `reply` predicts `y1`. The logit at `y1` predicts `y2`. I apply the causal shift once and average the negative log probabilities over the four answer targets in this batch. I ignore the other target positions using [PyTorch’s cross-entropy loss](https://docs.pytorch.org/docs/2.8/generated/torch.nn.CrossEntropyLoss.html). The position that predicts the first answer token can still attend to the speech. Its gradient reaches the projection through that attention path.

In my [one-layer attention test](/examples/slot_check.py), every one of the four projected speech vectors received a nonzero gradient. I then deliberately hid those vectors as attention keys. The loss still produced a number. All four speech gradients went to zero. That is a useful failure to manufacture before an expensive training run.

## Does the decoder read speech as language?

A projection can learn to make the decoder say the correct word. I wanted to know if the decoder could then *use* the word in a second task.

I trained a tiny text reader on eight words arranged in four pairs. Up and down, left and right, yes and no, stop and go. It gets one word vector followed by an instruction, either **copy** or **opposite**. I used a two-step gated recurrent unit with 48 hidden units. For each of three seeds, I trained the reader on all 16 combinations for 300 full-batch AdamW updates at a learning rate of 0.01 with weight decay 0.01. Each reader got all 16 training cases right. Then I froze it.

Next I replaced the text word vector with the output of a small convolutional speech encoder. The instruction stayed in the second slot. I never paired a recording with the **opposite** instruction in training. The frozen word embeddings had already been optimized on both text tasks, so the anchor gave the speech model indirect access to that supervision. I wanted to measure how well the adapter transfers a known rule. I compared two objectives with the same initial weights, examples and batch order within each seed.

- **Copy loss** trains the speech encoder by cross-entropy on the correct output word.
- **Copy plus an anchor** adds the mean squared distance between its 32-dimensional output and the frozen text embedding for that word, with weight one.

The second objective supplies information that the first can ignore. Many vectors could produce the same answer to “copy.” A different instruction might separate them.

While the original fits were running, I added a third condition. I had seen validation scores for the copy task. No test results were available yet. I rolled the coordinates of every target vector seven places, keeping the reader and its task embeddings unchanged. This preserves every norm and pairwise distance among the targets. The anchor now pulls the encoder toward different coordinates while the reader still expects the original ones. I used the same loss weight and the same three seeds.

<!--training-->

Each row uses the same 1,168 held-out clips. *Both* counts a clip only when the model follows both instructions correctly. Only the text reader trained on the opposite instruction.

| Loss | Seed | Copy | Opposite | Both |
| --- | ---: | ---: | ---: | ---: |
| Copy | 11 | 94.9% | 95.1% | 94.0% |
| Copy | 29 | 94.6% | 94.2% | 93.4% |
| Copy | 47 | 94.9% | 94.5% | 94.2% |
| Aligned | 11 | 94.7% | 94.7% | 94.1% |
| Aligned | 29 | 94.4% | 94.1% | 93.7% |
| Aligned | 47 | 94.2% | 94.4% | 93.9% |
| Rolled | 11 | 94.8% | 89.6% | 88.6% |
| Rolled | 29 | 95.3% | 93.9% | 93.4% |
| Rolled | 47 | 95.0% | 94.1% | 93.3% |

On **opposite**, mean accuracy was 94.6% with copy loss, 94.4% with the aligned target and 92.6% with the rolled target. The aligned-minus-copy differences were -0.4, -0.1 and -0.1 percentage points for seeds 11, 29 and 47. On **copy**, the three means were 94.8%, 94.4% and 95.0% respectively. I also checked that rolling the coordinates preserved the target Gram matrices. The largest absolute discrepancy in a float64 check was 7.1e-15.

A cheap baseline recognizes the word with **copy**, then looks up its opposite. It gets the second task right exactly when the copy is correct. I can compare that lookup with the neural reader, clip by clip.

How often does a correct copy come with a wrong opposite? I paired the two answers for each clip within each fit. **Lost** counts the times it copied the word correctly but missed the opposite. The denominator is the number it copied correctly. **Recovered** counts the reverse case, where it got the opposite right despite a wrong copy.

| Loss | Lost | Recovered | vs. lookup (pp) |
| --- | ---: | ---: | ---: |
| Copy | 34 / 3,323 | 26 | -0.23 |
| Aligned | 19 / 3,309 | 18 | -0.03 |
| Rolled | 114 / 3,330 | 27 | -2.48 |

The last column subtracts the lookup score from the reader’s opposite score in percentage points. I subtract Lost from Recovered and divide by all 3,504 clip–seed pairs. Each recording appears once per seed, and the set of correct copies can differ across fits.

If I were shipping this eight-word task, I’d start with the lookup. Adding the anchor cut the number of lost answers from 34 to 19. It also cut the number of recoveries from 26 to 18, and the model copied fewer words correctly to begin with. On **opposite** it finished below the plain copy model for all three seeds. The gap was five clips for seed 11 and just one clip for each of the other seeds. I wouldn’t pick a new training objective on that margin.

Seed 11 made the rolled control look particularly bad. Its 1,107 correct copies came with 72 missed opposites. The other two rolled fits lost 22 and 20. That spread is easy to miss in the average.

The rolled targets keep the geometry of the codebook, but they can make the two losses fight each other. I checked this directly by [feeding each target to the frozen reader](/experiments/full-duplex-speech/reader.json), with no speech model involved. The original vectors produced eight correct answers out of eight for each task at every seed. With the rolled vectors, the copy counts fell to 0, 3 and 0. The opposite counts were 1, 2 and 0. A gap between the two anchors can reflect that conflict. This test can detect whether the adapter and reader agree on a code. With only eight words, it cannot tell me whether the adapter learned a semantic representation.

## Where a fast implementation can change the answer

When I moved speech inference into vLLM, the troublesome comparisons involved the inputs. A conversation can look identical when printed as text and differ after the tokenizer and speech processor have done their work. I had to reconcile how the prompt was assembled, where the acoustic features entered it and how the inference path handled them in a batch.

I use a single unpadded request as a reference. I compare the token IDs, valid feature lengths and the ordered positions occupied by acoustic vectors. Then I compare the last prompt logits before sampling. I force the same next token through both paths and compare again with the key–value cache active. Letting the samplers choose independently would make a later difference much harder to localize.

I used the same two examples from the gradient check to inject three mistakes into an otherwise identical attention layer. For each row I checked whether any logit differed from the unpadded calculation by more than `1e-10` in double precision.

| Deliberate change | Prompt pass | After one token |
| --- | --- | --- |
| None | Both match | Both match |
| Count left padding in absolute positions | Short fails | Short fails |
| Let attention read padding | Short fails | Short fails |
| Advance past only one audio position | Both match | Long fails |

The last row is the one I keep coming back to. The long prompt has five real positions before the first answer, so that answer goes at zero-based position 5. If I count the three speech vectors as one marker, I put it at position 3. The prefill calculation was correct. The first cached step is where the two versions part company.

This is a [controlled test with random weights](/experiments/full-duplex-speech/slots.json) and absolute position embeddings. Different position schemes can behave differently. For a real port I’d use tolerances appropriate to the model and serving precision. The [vLLM multimodal integration guide](https://docs.vllm.ai/en/latest/contributing/model/multimodal/) and [Transformers cache guide](https://huggingface.co/docs/transformers/en/cache_explanation) cover the two interfaces this example brings together.

### What I would reuse

Two questions about the same clip share a prefix. I can cache the speech vector, or I can go one step further and cache the recurrent state just before the instruction. After that the two questions diverge.

I [counted multiply–accumulate operations](/examples/work_count.py) in the convolutional, linear and recurrent layers for one clip and two questions. I instrumented the layers on eight synthetic inputs and checked their shapes against a second calculation by hand. The two paths that reused work returned exactly the same logits as the first one in this check with randomly initialized weights.

| Reuse boundary | Encoder calls | GRU steps | Dense MACs |
| --- | ---: | ---: | ---: |
| Start over | 2 | 4 | 12,133,120 |
| Keep the speech vector | 1 | 4 | 6,089,984 |
| Keep the state before the instruction | 1 | 3 | 6,078,464 |

I’d start by caching the vector. It saves 6,043,136 operations. Moving the boundary a step deeper saves only another 11,520 in this model. The [counts](/experiments/full-duplex-speech/work.json) include all kernel positions, even at the padded edges. They leave out feature extraction, nonlinearities and memory traffic. An operation count can tell me what to try first. I’d still have to time it on the target system.

I compared two instructions on the first 32 held-out clips across all six original fits. Reusing the speech vector and recomputing it gave the same top choice in all 384 comparisons. The largest absolute logit difference was 0. Switching between a batch and one clip at a time also preserved every top choice, with a maximum difference of 4.29e-06. These tests measure agreement. They don’t measure elapsed time.

Then I noticed that those files were sorted. **All 32 were “down.”** I refit the aligned model at seed 11 on one CPU thread for a separate check and selected four clips per word. The 64 choices agreed under reuse, singleton inference and reversal of batch order. This model got 29 of 32 copy answers and 30 of 32 opposite answers right. A wrong answer can be completely reproducible.

For a larger serving system I’d put a boundary around that optimization. The encoder revision and preprocessing must match. A cache for the language model also needs the correct ordered prefix, including the actual speech features. Two requests that print the same audio marker can contain completely different speech. I tested this boundary in [a recurrent cache experiment](/notes/same-tokens-different-speech/) with synthetic audio slots and a forced continuation.

Batching has a different trade-off. I can raise throughput by waiting for more work and still make a person wait longer for the first sound. I separate queue time, feature extraction, prompt processing, first decoded token, first playable audio and first device output. My [FP8 audio serving study](/notes/fp8-voxtral/) is another case where a resource saving and a throughput improvement were easy to confuse.

## Back to “up” and “down”

The speech model has so far heard one word at a time. I now take held-out recordings from different speakers and average them sample by sample. In one trial the first recording is the person and the second is the loudspeaker. In the next trial I swap those roles, keeping the microphone samples identical.

A deterministic recognizer starting in the same state has to give the same answer twice if it receives only the mixture. When the words differ, it can get at most one of those trials right. It might get neither right.

The player knows something the microphone has lost. It has a copy of the signal sent for playback. I undo the mixer’s factor of two in every condition, including the microphone-only baseline. In this ideal mixer, `2 × microphone − playback` recovers the other word exactly. I tried an exact copy, a copy scaled to 80%, and a copy delayed by 160 samples. In the last case I zero-filled the front and dropped the last 10 ms of the reference to keep the classifier input one second long.

Try **None** first. Switch the loudspeaker from “up” to “down.” The mixture sounds exactly the same. Then select **Exact** and switch again. You can hear the other word emerge. The button plays the one-second waveform sent to the classifier. The predictions below were computed offline.

<span id="mixture"></span>

<!--figure-->

I used the **copy** instruction with each of the three aligned models. I counted a pair as solved only if the model identified the person’s word in **both** orientations. These counts use the 392 pairs with different words. The last column averages the three seeds.

| Reference | 11 | 29 | 47 | Mean |
| --- | ---: | ---: | ---: | ---: |
| None | 0 | 0 | 0 | 0.0% |
| Exact | 353 | 353 | 348 | 89.6% |
| 80% gain | 185 | 190 | 199 | 48.8% |
| 10 ms late | 3 | 4 | 5 | 1.0% |

A less demanding score counts each orientation separately. Over the same 784 decisions per seed, the mean accuracy was 46.9% without a reference, 94.8% with the exact signal, 74.1% at 80% gain and 43.5% with the late reference. The microphone-only system can score points this way even though it never resolves a role swap.

With the 10 ms delay, swapping the speakers changed the prediction in 150 of the 1,176 pair–seed cases. Only 12 of those changes got both words right.

After seeing these scores, I [measured the interference that remained](/examples/split_audit.py) in the 784 different-word orientations. At 80% gain, one fifth of the playback waveform survives, so its residual energy is 4% of the original. With a delay, the residual is the playback signal minus a shifted copy. Whether they cancel depends on how well those two waveforms line up.

With a 10 ms shift, subtraction left **more** interference energy than doing nothing in 748 of 784 orientations. The median ratio of residual to original playback energy was 1.97. The two perturbations were very different in size. I can’t use these scores to rank timing and gain errors at equal energy.

Could a system cheat just by recognizing the playback word? In the full set, including same-word pairs, each playback word occurs exactly 14 times with each possible user word. A rule that sees **only the playback label** can get at most 112 of 896 orientations right, or 12.5%. Seeing just the microphone gives a different ceiling. Even a perfect unordered recognizer can score at most 392 correct answers on the different-word pairs and 112 on the others. That’s 504 of 896, or 56.25%. The strict score above excludes those 112 same-word orientations.

Those ceilings assume a fixed rule with no trial IDs, order or memory between examples. They also explain why I care about the two inputs together. The reference tells me which source to remove. I still need the microphone to recover what the other person said.

I used 896 of the 1,168 held-out files. Each file enters one pair. My [check of the padded audio](/experiments/full-duplex-speech/splits.json) found 895 distinct waveforms among those files. All 896 ordered waveform pairs were distinct. They came from 260 speaker IDs, with one appearing in 17 pairs. I treat these scores as descriptions of this collection. Swapping roles or changing the training seed doesn’t create new speakers.

In a control, both people said the same word in 56 pairs. The target stays the same when I exchange their roles. Across the three seeds, swapping the reference changed the prediction in 14 of 168 pair–seed cases with exact subtraction, 1 at 80% gain and 6 with a 10 ms delay. Without a reference it changed zero times. Even perfect subtraction exposes the recognizer to two different voices, so changing the answer alone is a poor measure of success.

These are clean recordings mixed offline. The recognizer gets the processed waveform. It never learns to separate speakers, and every inference sees the whole clip. An actual device has to cope with room reflections, clock drift and a changing acoustic path. I also measured [when subtracting a delayed copy adds energy](/notes/playback-reference-delay/) and [what happens when the path changes after calibration](/notes/calibrating-playback-delay/). The energy sweep keeps the full delayed tail. The one-second classifier above truncates it. A [paired test of an update rule](/notes/detecting-playback-delay-jumps/) showed how a precaution against false resets could also reject a correct delay. On [a second dataset](/notes/moving-the-same-noise/), I held interference energy constant and moved the same fragment from one half of a digit to the other. In [five rooms with measured impulse responses](/notes/sixteen-echo-taps/), I asked where to spend sixteen echo coefficients. Keeping more of the impulse response’s energy sometimes made it harder to distinguish a stable path from a delay jump.

Even a perfectly isolated word does not tell me what to do next. A user saying “yes” might be encouraging the assistant to continue. [Full-Duplex-Bench v1.5](https://arxiv.org/abs/2507.23159) examines overlap handling in spoken dialogue, where that distinction matters.

## Deployment ends at the player

On the serving side I worked with asynchronous generation, streamed output and interruption handling. In a cascaded pipeline, synthesis can be speaking an early phrase while the language model is still finishing the answer. Short segments help release audio earlier. Cut a phrase too soon and the synthesizer loses context for its pronunciation and rhythm.

Imagine the reply is “Take the stairs / to the platform / on your left.” The client plays the first two segments. The user interrupts. The server has already generated the third segment.

I would cancel the old generation, stop feeding its synthesis queue and have the player reject late packets for that turn. I would also ask the player to return a cut point. **Which contiguous part of the answer reached output before playback stopped?** The next model prompt should not assume the user heard “on your left.”

A returned marker can be ambiguous. In [Twilio’s streaming protocol](https://www.twilio.com/docs/voice/media-streams/websocket-messages#send-a-clear-message), clearing the playback buffer can return outstanding marks. Treating every returned mark as evidence of playback would put words back into the conversation that were just discarded.

I wrote a [message ordering test](/examples/turn_commit.py). Two sessions deliberately share a turn number. The interrupted session starts with segment one confirmed. I deliver four events for it in every possible order. Generation and a returned marker both point to segment three, an old playback receipt points to one and the cut points to two. I interleave one update from the other session. That gives 120 delivery orders.

My first test missed a bug. Suppose the player reports finishing segment two, then the older receipt for segment one arrives, then the cut at two. A server that insists on receiving progress in order rejects a perfectly good conversation. I added that second progress message and enumerated all 720 orders.

| History rule for the interrupted turn | Failures in 120 | Failures in 720 |
| --- | ---: | ---: |
| Keep the position from the last event of any kind | 90 | 432 |
| Keep the last progress or cut position | 60 | 240 |
| Reject a progress update that goes backwards before the cut | 0 | 120 |
| Commit the cut and ignore stale updates | 0 | 0 |

The second row isolates a race even after I discard the generation and marker events. In the six-message test, the old receipt at one comes last among the three player positions in exactly a third of the orders. Those 240 histories lose a segment the listener actually received.

I now take the maximum of valid progress snapshots for the active turn. A cut must be at least that far along and no farther than the amount sent. I commit it once, advance the turn and ignore old receipts. That preserved the boundary and kept the other session intact in both tests. This rule assumes the player eventually delivers a truthful cut for a **contiguous prefix**. A missing cut leaves the heard portion uncertain. Taking the largest packet number across a gap would be unsafe. These are counts of software test cases, not estimates of network failure rates.

Before a rollout I’d run a second test with recorded output. I’d measure the first audible reply and the final sample of the interrupted reply on the same clock, under light load and while several conversations overlap. I’d bound the queue in milliseconds of audio, track false interruptions and look for replies that return after a gap. I’d also check disconnects and reconnections while synthesis is still active. My [packet replay experiment](/notes/voice-interruptions/) shows why the first silence can be misleading.

A player receipt is still a software observation. The microphone problem at the start of this article comes back at the very end. To know what reached a listener, I need evidence from the output side.

## Run the experiments

I used the [mini Speech Commands subset](https://www.tensorflow.org/tutorials/audio/simple_audio) of [Pete Warden’s dataset](https://arxiv.org/abs/1804.03209), distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I split by the filename prefix before `_nohash_`. The training, validation and test partitions have 1,225, 262 and 263 disjoint speaker proxies, with 5,585, 1,247 and 1,168 clips respectively. I used all eight classes and no test labels for checkpoint selection.

An independent [standard-library check](/examples/split_audit.py) compared the actual PCM samples after padding. I found 27 pairs of files with identical padded samples. There were 21 pairs in training, two in validation and four in test. None crossed a split or disagreed on the word label. I kept the original files and denominators. An exact match check can miss near-duplicates and different IDs for the same person.

I right-padded each clip to one second at 16 kHz. A 25 ms Hann window with a 10 ms step gives 98 complete frames. I used 48 log-mel bands and standardized them with training statistics only. Four temporal convolutions of width five use 80, 96, 112 and 128 channels, with strides 1, 2, 2 and 2. Each convolution is followed by batch normalization and SiLU. I average the final sequence over time and apply dropout at 0.15 before the linear projection. I trained each adapter for 18 epochs with AdamW, batch size 96, weight decay 0.01 and a cosine schedule starting at 0.003 with a floor of 0.0001. I kept the earliest checkpoint with the best validation copy score. Seeds 11, 29 and 47 share a split, so their spread reflects training variation on these data.

For a quick check, [clone the repository](https://github.com/Hyunnicolou/hyunnicolou.github.io#check-the-results) and run `python3 -B public/examples/check_results.py`. It recomputes the role-swap rates, checks which validation epoch won for each of the nine fits and counts the errors relative to the lookup. The full experiment requires training.

Use Python 3.10, PyTorch 2.8 and NumPy 2.2.6 on CPU. Put the [training program](/examples/duplex_lab.py), [rolled-target control](/examples/anchor_control.py), [direct reader probe](/examples/reader_probe.py), [balanced batch check](/examples/batch_audit.py), [RMS calculation](/examples/envelopes.py), [split audit](/examples/split_audit.py), [operation counter](/examples/work_count.py), [attention test](/examples/slot_check.py), [playback test](/examples/turn_commit.py) and the [unmodified dataset archive](https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip) in one directory. Keep Python assertions enabled.

```sh
python duplex_lab.py mini_speech_commands.zip
python anchor_control.py mini_speech_commands.zip
python batch_audit.py mini_speech_commands.zip
python reader_probe.py > reader.json
python envelopes.py mini_speech_commands.zip > envelopes.json
python split_audit.py mini_speech_commands.zip > splits.json
python work_count.py > work.json
python slot_check.py > slots.json
python turn_commit.py > history.json
```

The [up](/experiments/full-duplex-speech/up.wav) and [down](/experiments/full-duplex-speech/down.wav) recordings are unmodified one-second clips from the [Speech Commands dataset](https://research.google/blog/launching-the-speech-commands-dataset/) by Pete Warden, Google and contributors, via TensorFlow’s mini subset. They are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The demo mixes them and subtracts the selected reference in the browser. It uses no microphone. The RMS script finds the same two files in the archive.

The [training curves and all seed results](/experiments/full-duplex-speech/results.json), [rolled-target fits](/experiments/full-duplex-speech/anchor-control.json), [direct reader predictions](/experiments/full-duplex-speech/reader.json), [balanced batch measurements](/experiments/full-duplex-speech/batch-audit.json), [attention checks](/experiments/full-duplex-speech/slots.json), [normalized RMS traces](/experiments/full-duplex-speech/envelopes.json) and [playback counts](/experiments/full-duplex-speech/history.json) are available separately.

---

I used AI assistance to organize my engineering notes, build the public tests and edit this article. The examples use public or synthetic signals throughout.
