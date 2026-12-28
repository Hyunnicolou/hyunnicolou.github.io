---
title: "Four LoRA runs and one fragile answer"
description: "Three runs fixed the same question. The fourth tied on it. None improved the paired score or reduced false write intents."
topic: "Evaluation"
tags: ["voice agents","intent classification","Qwen3-Reranker","LoRA","negative result","matched budget","supervised fine-tuning","paired evaluation","confusion matrix"]
date: 2026-12-28
draft: false
dataFigure: "agentNote"
order: -1
---

“Could we send the invitation on Monday?” and “Send the invitation on Monday instead” share a date and an apparent goal. I would be quite happy for an assistant to answer the first question. I would be surprised if it actually moved the invitation.

These are illustrative examples of a distinction I tried to teach a small model. My test required both sides of each pair to be right. If the model calls every utterance a question, it gets one of the two examples above for free.

I trained four adapters. Three improved the item score from 18 to 19 out of 48. When I compared their predictions, **all three had fixed exactly the same item**. Its partner was still wrong.

## Which model actually trained?

In the [earlier diagnostic](/notes/voice-confirmation/), a small instruction model often confused corrections with cancellations. I planned a generative fine-tuning study, but the planned 1.5B checkpoint download did not finish. Before evaluating on the final set I recorded a narrower test using [Qwen3-Reranker-0.6B](https://huggingface.co/Qwen/Qwen3-Reranker-0.6B/tree/e61197ed45024b0ed8a2d74b80b4d909f1255473).

The input is text. For each example I paired the visible context and utterance with six fixed intent descriptions. For candidate *j*, the relevance score is the last-position logit for “yes” minus the logit for “no”, following the [model’s scoring interface](https://huggingface.co/Qwen/Qwen3-Reranker-0.6B). I grouped the six scores into a single classification problem.

```text
score[j] = logit_yes[j] − logit_no[j]
loss     = logsumexp(score) − score[gold]
```

There is one supervised target per example. The six candidates compete in the denominator. A large absolute shift in every relevance score can leave the predicted intent entirely unchanged. I therefore tracked the gap between the two leading candidates on the item that moved.

## Match the budget before comparing the data

Both arms used 36 examples, six per intent. Each aligned row had the same context, label and position in the shuffled order. The ordinary arm used direct requests. The targeted arm put competing intentions close together in the wording, guided by development errors from the earlier model.

I matched the token lengths of all six candidates for each aligned row by searching over short courtesy endings. Each run consumed 25,326 non-padding tokens and 41,472 padded positions, the latter from `36 × 6 × 192`. This controls sequence lengths. The endings can still change pragmatics. A cue chosen to make the budget fair can also make a request sound less direct.

I fitted rank-4 LoRA adapters with scale parameter α = 8 and no dropout on the query and value projections of the final four layers. That left 81,920 trainable parameters. I used AdamW with learning rate 0.0002, zero weight decay and a gradient norm limit of 1. One example per update, one pass, 36 updates. Within each seed I checked the same initial adapter weights and sample order. I used the final checkpoint from each run.

The final set has 24 pairs with a shared context inside each pair. A separate AI agent wrote them from the label definitions. The final evaluation followed the four fits. Exact normalized contexts and utterances had no overlap with training. Related meanings and templates can still cross that boundary. No human panel adjudicated whether a question implied permission to act.

## Read the score from the pair upward

Use the controls to switch between the base and four trained adapters. Seeds 1 and 2 are 721028 and 721029. Each little bar is a pair, sorted by the number of correct answers. The matrix underneath shows which labels absorbed the errors.

<!--figure-->

The base solved both members of three pairs, one member of twelve and neither member of nine. That is `2 × 3 + 12 = 18` correct items. Three adapters moved one pair from zero correct to one. None moved a pair from one to two.

I went back to the stored candidate scores after seeing that pattern. On the changing item the correct answer was an inquiry. The competing label treated the utterance as encouragement to continue speaking. Here is the signed difference, inquiry minus backchannel, in logit units.

| Fit | Margin | Correct items |
| --- | ---: | ---: |
| Base | −0.0390625 | 18 |
| Ordinary, seed 1 | +0.03125 | 19 |
| Targeted, seed 1 | +0.015625 | 19 |
| Ordinary, seed 2 | +0.03125 | 19 |
| Targeted, seed 2 | 0 | 18 |

At exactly zero, the recorded selection rule took the first maximum. Backchannel preceded inquiry. Reversing that tie would award one more item to the second targeted run. It would leave the paired result unchanged because the model still treated the explicit change in the other half as a question. I kept the scoring rule fixed and treat this calculation as a post hoc explanation of a saved decision.

## The errors that mattered to the tool

In all five conditions the same 11 of 32 non-write examples were assigned a write intent. Four were inquiries, three required clarification, two were requests to stop speaking and two were acknowledgements. Of the 16 genuine write requests, five cancellations became corrections. A sixth write request became a question.

Those were predicted labels. No tool executed them. The distinction matters because my [reference controller](/notes/voice-timeout/) assumes the intent is already correct.

Each condition scored 13/24 on a direct-intent regression set and 16/16 on a small retrieval check. These screens have little power to detect broader regressions. The targeted data also came from a different model’s confusions. The untouched ranker had already scored 19/24 on the development set used to identify those confusions.

I stopped after the planned comparisons. For another round I would first ask independent readers which utterances authorize a change, retain their disagreements and collect a fresh test. I would compare stronger frozen baselines before choosing any new training examples. I would keep this set for regression checks, including the tied decision.
