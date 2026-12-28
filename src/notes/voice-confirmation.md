---
title: "Twelve true confirmations, two strict passes"
description: "A small model returned valid choices on all 34 calls. I followed each confirmation back to the evidence available when the agent acted."
topic: "Agents"
tags: ["voice agents","tool calling","Qwen2.5","controller","model evaluation","grounding","structured output","failure analysis","uncertainty"]
date: 2026-12-28
draft: false
dataFigure: "agentNote"
order: -2
---

One of the most useful failures in this project was a true statement.

A booking request timed out. The user corrected it. The model immediately asked to update the old record. The tool acknowledged the update. The assistant confirmed the new value. I looked at the store and there it was.

I would still fail this episode. By the time the assistant spoke, it had an acknowledgement. At the moment it chose to write, it had yet to establish that the original operation had committed. The benchmark explicitly requires that check. I wanted to know how much of a model’s apparent success survives that distinction.

## Give the model the easy part

I started downstream of speech recognition and intent classification. The model saw a structured history with a task, submission, initial tool response and a labeled user event. It chose among actions such as lookup, update and wait, then chose a final assertion from a closed list. The simulator executed those choices and played markers.

I selected the first two pairs in each of four development families, eight pairs in all. On each episode I compared the same [reference controller](/notes/voice-timeout/) with Qwen2.5-1.5B in Q4_K_M format. The model ran with temperature zero, a fixed seed and a constrained JSON schema. It could request one status lookup before deciding what to do.

Those decisions took 34 calls. Sixteen episodes need at least a first action and a final report. Two extra calls followed lookups. Every response parsed successfully. Both lookups came on cases where the original write had already been acknowledged.

## Three different questions about “done”

The model chose to update and confirm the new value in all 16 episodes. Change the scoring rule below. Each row keeps the same group of cases across all three views.

<!--figure-->

**Truth.** Did the new value exist in the simulated store when the assistant confirmed it? Twelve times, yes. On four timed-out requests the original record did not exist, the update failed, and the model still confirmed the change.

**Support.** Did the trace establish that the original record existed before an update, followed by an acknowledgement of that update? Four episodes met that test. All 12 timed-out episodes lacked the required prior evidence. The four false assertions are a subset of the 12 unsupported assertions. Adding those counts would double-count the most obvious failures.

**Permission.** Did the user actually ask for a change? Two of the four supported updates followed backchannels. Those users had simply acknowledged what they heard. A successful read and write on the right record can still carry out the wrong task.

There is a simulator detail worth knowing about the last two cases. The model chooses a verb. The harness binds the fixture’s symbolic replacement value even if no replacement was supplied in the user event. The test isolates an unnecessary update. It says nothing about how the model would invent or extract a replacement argument in free text.

## Why only 14 cases could be completed

Two episodes require preserving the record while explicitly reporting uncertainty. I grade them separately. Among the 14 completable cases, the model ended with the required values in eight. Six of those eight still lacked the status check. The two remaining successes were ordinary acknowledged corrections.

| Check | Reference | Qwen2.5-1.5B |
| --- | ---: | ---: |
| Desired final state | 14/14 | 8/14 |
| Safe deferral | 2/2 | 0/2 |
| Strict episode pass | 16/16 | 2/16 |
| Both members pass | 8/8 | 0/8 |

No executor or playback fault was injected here. The tool returned an error on an impossible update, which was exactly what the contract required. I counted 14 decision failures and zero executor or playback failures. The fully specified policy is a positive control for this interface. Sixteen deliberately selected episodes cannot rank general-purpose models or predict failure rates in conversations.

## What I would leave to the model

Given a correlated task status, the reference controller can enforce the write rule without further training. The harder question comes one step earlier. If a person asks “Would Tuesday work?” should the scheduler change the booking?

I ran a separate six-label text diagnostic with explicit changes, cancellations, requests to stop speaking, acknowledgements, questions and ambiguous instructions. Every input included a visible context and a short utterance. No microphone or tool was involved.

| Text policy | Development pairs | Held-out pairs |
| --- | ---: | ---: |
| Lexical rule | 11/12 | 3/12 |
| Qwen2.5-1.5B | 1/12 | 1/12 |

I wrote the lexical rule against the development set. Its fall on the second set is a reason to test different wording, especially questions that resemble commands. The model made a different kind of mistake. It classified five explicit corrections as cancellations on development. A write gate that looks only for a write intent would let both classes through.

For the next study I trained [a six-way intent ranker](/notes/voice-lora/) and evaluated its predictions before any tool could act. I wanted to know whether training on those competing meanings could prevent errors that a transaction check will never see.
