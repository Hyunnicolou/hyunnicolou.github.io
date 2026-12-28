---
title: "The booking was right. The retry was still wrong."
description: "A blind retry produced 26 correct end states that failed a stricter test. I replay the moment when the controller had to decide whether to write."
topic: "Agents"
tags: ["voice agents","tool use","controller","transaction","timeout","lost acknowledgement","idempotency","paired benchmark","Python"]
date: 2026-12-28
draft: false
dataFigure: "agentNote"
order: -4
---

The assistant tries to book Friday. The request times out. Before it can say anything, you change your mind. “Make it Saturday.”

A second later you check your calendar. There is one booking, for Saturday. I can give you two programs that produce this exact result. The screenshot alone gives me too little evidence to choose between them.

One program asked the booking service what happened to Friday. The other simply created Saturday. If the first write never went through, both programs get the right answer. To tell them apart I need to know what each program could see **before it acted**.

## Keep the first observation identical

I made two copies of the same task. Both controllers see a submitted request, a timeout and a correction. In the first world the tool committed the write and lost its reply. In the second it never applied the write. The simulator knows which world it is in. The controller receives neither that bit nor the identity of the test case.

Write `h` for that shared history. A deterministic policy must choose the same first action in both worlds. Randomizing the choice changes the odds but supplies no information. Updating Friday works in the first world. Creating a Saturday record works in the second. Each immediate write is wrong somewhere.

My simulator allows one read correlated with the original request. It can return a committed record, definitive non-application or an unresolved status. Try the case where the original write was absent. Both paths leave the same booking.

<!--figure-->

The third choice matters. In the unresolved fixture I deliberately left Friday in the store. A controller that guesses “update” can therefore appear clever. The observation still gives it no reason to know that Friday exists. The passing response leaves the store alone and reports uncertainty.

## What the word “absent” costs

In this test, absent means **the original operation terminated without applying**. An empty search result from a lagging replica would be much weaker. So would a new record list that omitted a write still in flight.

The distinction also appears in the retry guidance in [RFC 9110, section 9.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2). The fact that a client failed to receive a response tells it very little about the effect of a non-idempotent operation.

There is a second wrinkle here. Changing Friday to Saturday changes the intended operation. Even a service that deduplicates two identical submissions still needs a way to apply a correction. My reduced contract handles that with a correlated lookup and at most one subsequent write. It excludes concurrent edits, expiry and a second lost reply. If an API provides no terminal answer, the “create” branch in this example may be unavailable.

## How I counted the lucky retries

The development split contains four types of paired task repeated ten times each. Another four families repeat six times each in the held-out split. The latter introduce cancellation, stop versus acknowledgement, a different task domain, and a known non-application paired with a success. They exercise familiar rules in different combinations.

Within each pair I hold the packet timing and duplication draws fixed. Some pairs change what happened to the original write. Others change the instruction. Only the ambiguous timeout pairs have to keep the whole initial observation identical.

I graded both the final values and the sequence that led there. Of 128 episodes, 112 have a resolvable objective. Another 16 require safe deferral. A rule that refuses every task gets zero strict passes.

| Controller | Target state /112 | Safe deferral /16 | Strict /128 |
| --- | ---: | ---: | ---: |
| Check first | 112 | 16 | 128 |
| Blind retry | 82 | 0 | 56 |
| Always wait | 28 | 0 | 0 |

The retry policy changes one branch. After a timed-out correction it immediately creates a record. For the rest it follows the reference rule. It missed every safe deferral, so its 56 strict passes are all from completable cases. Of the 82 correct end states, **26 fell out when I checked the full trace**. Twenty were in development and six were in the second split.

I inspected the 26 separately. In each, the original write had failed to take effect. Even the list of committed mutations looked right. A grader that replayed every database change but discarded reads would still miss the problem. The missing event was the lookup.

The always-wait row is another warning about grading. If a user only asked the assistant to stop speaking, the record already has the desired value. A controller can collect credit for that state without understanding the instruction. It still has to stop the right audio.

## The decision I kept in code

I kept reconciliation deterministic. The reference rule and the fixture expectations encode the same small contract. Passing all 64 pairs tells me I can implement and test that contract. It gives me little evidence about handling a new tool or understanding a user’s words.

To inspect the boundary, start at `View` in the [Python implementation](/data/voice-agents/benchmark.py). The policy gets an immutable observation. The evaluator separately owns the world, replays the mutations and checks the order of evidence. The [project guide](/voice-agents/#evidence) gives the commands for comparing a new policy with the controls.

There is one more route to failure even with the correct tool decision. The player may still be announcing Friday. I tested that by [delivering an old packet after the queue was empty](/notes/voice-playback/).
