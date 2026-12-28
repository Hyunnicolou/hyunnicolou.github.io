---
title: "When the transcriber introduces itself"
description: "On 5,559 recordings, changing how I scored the opening words reversed the estimated FP8 effect. The model outputs stayed fixed."
author: "Jiaqi Guo"
topic: "Inference"
tags: ["FP8","audio inference","A100","Qwen2-Audio","WER","ASR","normalization","scoring","LibriSpeech","wrappers"]
draft: false
date: 2026-12-28
order: 17
dataFigure: "fp8Note"
---

Ask an instruction-tuned audio model for a transcript. Sometimes it gives you a sentence announcing that the transcript is about to begin. Should those words count as recognition errors?

In my Qwen2-Audio comparison, the answer changed which cache format appeared more accurate on both LibriSpeech test splits.

## A seven-word answer to a three-word question

Imagine a recording of “we leave tomorrow.” The system puts “The exact transcription is” and a colon ahead of the three words. This example is invented. Align the seven words against the three reference words and you get four insertions, or 133% word error rate. A scorer that removes the introduction would report zero.

I care about both answers. A user pasting the result into subtitles may have to delete four words. If I’m trying to measure how well the model recovered the acoustic content, the same four words tell me very little.

## Three readings of the same outputs

The run used [Qwen2-Audio-7B-Instruct](https://huggingface.co/Qwen/Qwen2-Audio-7B-Instruct) with Transformers scaled dot-product attention on A100. The weights and attention inputs were BF16. The variant stored keys and values in E4M3 and converted them back before attention. The instruction asked for transcription only. No output in the comparison reached the 256-token generation cap.

The original score used normalized words, keeping conversational framing. A post hoc rule recognized a short list of leading phrases ending in a colon. For matching replies it removed the introduction and trimmed surrounding single quotes. A second pass stripped outer single quotes even on replies without a recognized introduction. Apostrophes inside words were retained.

<!--figure-->

On test-clean the unstripped outputs gave **267 extra edits** with FP8. After the prefix rule, FP8 had 31 fewer. That’s a swing of 298 edits, with no change to the generated text or the 52,576 reference words.

I like to check the arithmetic from the opposite direction. The prefix rule removed 7,620 edits from BF16 and 7,918 from FP8. The difference is 298. It would be easy to mistake that uneven reduction for a change in acoustic recognition.

| test-clean | BF16 edits | FP8 edits | FP8 − BF16 |
| --- | ---: | ---: | ---: |
| Keep framing | 9,794 | 10,061 | +267 |
| Prefix rule | 2,174 | 2,143 | −31 |
| Also trim quotes | 1,525 | 1,520 | −5 |

Apostrophes matter because the normalizer preserves them for English contractions. A quote attached to a boundary word can turn an otherwise correct word into a substitution. Once I allowed the extra trim, the gap narrowed to five edits.

## The second split made the choice harder

On test-other the original estimate was +0.520 percentage points of WER. The prefix rule moved it to −0.113, with a paired 95% speaker interval of [−0.216, −0.026]. The extra trim gave −0.071, with an interval of [−0.167, +0.005].

I could get a seemingly persuasive improvement by stopping after the first cleanup. But I chose these checks after seeing the outputs. The intervals describe variation across speakers under each fixed rule. They don’t account for the choice of rule.

I also checked a duration restriction, dropping the nine test-clean and seven test-other recordings longer than 30 seconds. Under the last rule, the differences became −0.002 and −0.072 points. Restricting duration did little to settle the scoring question.

## What I would specify before the next run

I’d report the delivered-text score and a transcript-only score side by side. I’d freeze the accepted wrappers and quotation rules on other material. I’d also test them on speech that genuinely begins with one of those phrases. A prefix remover has no way to know whether a speaker actually said those words.

These were paired comparisons of 2,620 and 2,939 recordings, with 40 and 33 speakers. I checked the repeated normalized outputs, counted each recording once per condition and used the archived 10,000-draw speaker intervals. I have no matched base-checkpoint run here. The result applies to the instruction-tuned setup.

Removing text changes the numerator. [Removing whole recordings](/notes/fp8-tails/) can also change the denominator.
