---
title: "The checkpoint I would have picked for the wrong task"
description: "A model learned to repeat a word. Could it follow a second instruction? I revisited nine saved fits and asked what would happen if I picked a winner on repetition alone."
topic: "Speech"
tags: ["full-duplex speech","duplex series","checkpoint selection","speech–text alignment","Speech Commands","transfer","embedding"]
date: 2026-12-28
draft: false
order: 2
dataFigure: "duplexNote"
---

If I had picked a speech model by the number of words it could repeat on validation, one of my choices would have looked excellent. It repeated 1,168 of 1,247 words correctly. The simplest model scored 1,155.

Then I would have asked both models to say the opposite of each word. The validation winner got **64 fewer answers right** on that instruction in the held-out set.

I didn’t make this selection during training. I reconstructed the decision afterward from nine saved fits. I wanted to know which part of my evaluation would have warned me about the failure before I looked at the test scores.

## A reader that already knew the rule

When I worked on speech–text alignment, a practical question was how to tell whether a language model could use what its audio input represented. Transcription alone gave me a narrow view. In my [public miniature](/notes/full-duplex-speech/#does-the-decoder-read-speech-as-language), I gave the reader two ways to use the same word.

I trained a small recurrent reader on eight text words and two instructions. Given “up,” **copy** should produce “up” and **opposite** should produce “down.” Each reader learned all 16 combinations. I froze the reader and replaced the input word with a 32-dimensional vector from a convolutional speech encoder. The speech encoder only received recordings paired with **copy**.

I tried three training objectives.

- **Copy** minimizes the cross-entropy of the copied answer.
- **Aligned** adds the mean squared distance to the word’s frozen text embedding, with weight one.
- **Rolled** uses the same penalty after rotating the list of 32 coordinates by seven places. The text reader keeps its original coordinates.

The text targets carry information from training on both instructions. Only the speech examples lack an opposite instruction. This matters when interpreting the result as transfer.

## What I selected, and when

I used 8,000 recordings from the eight-word subset of [Speech Commands](https://arxiv.org/abs/1804.03209). I grouped filenames by speaker prefix, shuffled the groups with seed 2026 and kept them disjoint. Training had 5,585 clips, validation 1,247 and test 1,168. The repeated number 1,168 in the opening is a coincidence. One is a count of correct validation answers and the other is the entire test set.

Within each seed I matched initialization and data order across objectives. The speech adapter ran for 18 epochs with batches of 96, AdamW, weight decay 0.01 and a cosine schedule from 0.003 to 0.0001. I saved the earliest epoch with the highest validation copy score for each fit. For example, the rolled run at seed 11 reached 1,168 at epochs 14 and 18. Epoch 14 won the tie.

The rolled control was added after I had seen validation results for copy, before I had test results. The **second choice**, comparing objectives within each seed by their best validation scores, is the retrospective part of this note. I included the deliberately disturbed control to see whether the selection rule could spot it.

<!--figure-->

The picks were rolled, aligned and rolled. Their differences from the copy-only model on **opposite** were −64, −1 and −5 correct answers on the same 1,168 recordings. Seed 11 accounts for 64 of the 70 net misses. I would be wary of a summary that left out how much one fit mattered.

Even if I drop the deliberately disturbed control, validation still favors the aligned objective on seeds 11 and 29. Its opposite counts there were 1,106 and 1,099, against 1,111 and 1,100 for copy. Seed 47 would keep copy. The large miss disappears and there is little reason in these results to add the penalty for this task.

## Geometry can survive the wrong coordinate system

Let **E** have one row for each text word, and let **P** permute the coordinates. The new table is **EP**. Its Gram matrix is `E P Pᵀ Eᵀ = E Eᵀ`. Every distance between two target words survives. The frozen input weights of the reader still act on the original coordinates.

I could test that mismatch without a single recording. In a [direct probe](/experiments/full-duplex-speech/reader.json) I passed the target vectors themselves to the reader. The original vectors gave all eight correct answers on each instruction for each seed. The rolled targets broke that behavior. Yet the trained speech adapter in the seed 11 rolled condition copied 1,107 of 1,168 test recordings correctly, only two behind the copy baseline.

The apparent contradiction is useful. The training objective lets the adapter trade off matching the target vector against satisfying the copy output. A vector that satisfies one instruction need not fall in the right decision region for the other one. I did not save a per-clip trajectory that would let me identify that mechanism in any individual error.

## A choice I would make before the next fit

If the product needs both behaviors, I would reserve a validation set for both. On each recording I would score the conjunction of the two answers and include a lookup rule that takes the recognized word and returns its opposite. A reader that solves this closed task should have a good reason to displace that rule.

If the research question is transfer to an unseen instruction, selecting on **opposite** would spend the very evidence I want to keep. In that case I would choose on copy, lock the checkpoint and evaluate transfer once. Tuning a better selector would need a different development instruction and a fresh held-out task.

The saved curves contain copy scores for every epoch. They contain test results for the selected checkpoint only. I can reconstruct the choice between fits. I cannot tell you the opposite accuracy at epoch 18 of a run selected at epoch 14, or how much a different early-stopping rule would have helped.

[Original fits](/experiments/full-duplex-speech/results.json) · [Rolled control](/experiments/full-duplex-speech/anchor-control.json) · [Training program](/examples/duplex_lab.py) · [Control implementation](/examples/anchor_control.py)
