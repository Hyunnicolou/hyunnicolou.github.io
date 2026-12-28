---
title: "How I built an autonomous factor research lab"
description: "I designed three feedback loops for finding signals, testing their effect on a portfolio and deciding what to investigate next. A separate verifier protects the evidence those loops must never learn from."
topic: "Quant Research"
tags: ["research systems", "factor research", "automated discovery", "research agents", "experiment design", "distributed systems", "evaluation"]
date: 2026-12-28
order: 2
draft: false
dataFigure: "researchSystem"
---

I built a system that can propose an equity factor, test it in a simulated portfolio and plan the next experiment while I’m away. The hardest part was getting it to recognize when it already knew the answer.

An equity factor gives each stock a score at a particular time. A search program can generate scores much faster than I can explain why any of them should matter. I wanted a lab that could propose an explanation, run a comparison that might disprove it and use the result to choose the next experiment.

That required decisions at three different levels. Which signal should I investigate? Would it change a portfolio once the trades compete for the same cash? Given what I’ve learned, where should the next unit of research time go?

<!--figure-->

## What the model gets to decide

I gave the language model the role of research planner. It reads a bounded summary of prior development experiments. It can propose a hypothesis, describe the direction of the expected effect and point to a previous result that motivates the test.

Before a proposal enters the queue, the system checks that the cited evidence exists, that the calculation makes sense for its inputs and that the requested number of candidates is within bounds. The model can revise its explanation. The evaluation rules and access to fresh data stay under separate control.

Consider a hypothetical proposal to reduce portfolio risk. If the new portfolio loses less, the reason might simply be that it invested less. I want that competing explanation on the experiment record while I can still design a comparison around it.

## Loop one · Discover a signal

A proposed calculation becomes a typed expression. This gives me a common language for ideas from the planner, edits to earlier candidates and candidates drawn independently of the model. The compiler can recognize when several candidates share the same intermediate calculation and evaluate it once.

There are two different reasons to keep alternatives around. A candidate with a modest score can behave differently from everything already in the archive. An apparently excellent candidate may reproduce a ranking I already have. I group candidates by behavior so that the next search has more to choose from than near copies of yesterday’s winner.

I keep the time of a decision separate from the time its outcome becomes observable. A proposed input has to belong to the information available at that decision. If a fitted component needs historical outcomes, its fit must finish before the account replay that uses it.

The evaluator starts with inexpensive checks and spends more on candidates that survive. I also send a sample of rejected ideas through deeper evaluation. That gives me a way to ask which candidates the early screen is losing. An audit result has a separate place in the record. It cannot quietly turn a failed screen into a pass.

## Loop two · Find out what changes in a portfolio

A useful score can have almost no effect on a portfolio. The new preference may apply to a position the account already holds, or the cash needed for a trade may already be committed.

I freeze the reference strategy and compare two simulated accounts under the same historical conditions. One keeps the reference. The other changes the decision under study. Each account has to reconcile its own cash, positions, transactions and costs. When several components want the same capital, the simulator makes them compete for it.

For the risk example, I would look for a comparison that changes exposure without using the proposed information. I would also ask what happens when I disturb the timing of the signal. If a simpler change explains the same outcome, the original explanation loses support. If the data cannot distinguish them, that uncertainty belongs in the result.

The object I want to inspect is the difference between the two decisions. A return curve alone leaves out which orders changed, which could be filled and how much of the difference came from taking less risk.

## Loop three · Decide which question earns another run

The research controller has a budget of its own. It can shift effort between exploring unfamiliar ideas and following up on existing evidence. I reserve room for independent exploration because a planner trained on its own short list can gradually stop seeing alternatives.

I keep three kinds of memory. An experiment records what happened under a particular setup. A claim links an explanation to evidence for and against it. A research procedure describes how to investigate a class of questions. Those records age differently. A new experiment can weaken a claim without changing what happened in the old run.

The controller itself needs a baseline. If I change how the lab selects experiments, I want to compare the old and new policies with the same information and research budget. Counting the best result each found would reward the policy that tried more variations. I use a similar control in my [work on recursive self-improvement](/rsi/).

## Where the three loops meet

I turn each admitted plan into a graph of tasks. A model call, a batch of numerical evaluations and an account replay draw on different resources. If unfinished work accumulates, the controller can slow the intake of new proposals. Separately, I record how much work each experiment costs. I can run the scheduler with accounting alone or have it enforce rolling limits.

The question that determines what can run in parallel is **which tasks share state?**

Independent workers can score different candidates against the same read-only data. Once their inputs are ready, the reference account and the proposed alternative can run side by side. The comparison has to wait for both.

Within one account, imagine a sale that cannot go through on Monday. On Tuesday the account still owns the position and the cash from the sale is unavailable. Splitting the replay into independent days would let Tuesday spend money the account never received. I parallelize across independent accounts and preserve the sequence of decisions inside each one.

The research record connects the result to the original question. If a worker fails before one account finishes, the question stays open. If both accounts finish and the comparison contradicts the prediction, the planner has a reason to change direction.

## When is a new task old work?

This is where I made a design mistake. I had been checking for duplicate plans. Two plans could contain different secondary ideas while asking for exactly the same primary portfolio comparison.

In one bounded review, I counted **40 completed tasks and 38 distinct comparisons**. Looking only inside that batch, I would have counted two repeat occurrences. When I followed each task back to the full history, **11 of the 40** pointed to earlier results outside the batch. Both repeated comparisons were among those eleven tasks. The two counts answer different questions.

I moved the check ahead of the queue. The system compares the decision being tested under a particular reference, dataset and evaluation protocol. A match is useful only if the original account records are still available. A changed reference or a missing result can justify another run. A rewritten rationale cannot. The planner can see the earlier comparison and decide whether a secondary idea deserves a separate experiment. A deliberate rerun remains possible. This distinction matters when I ask how much new evidence the lab is producing.

## What survives an interruption

An experiment can outlive the worker running it. A worker holds a temporary claim on a task. If it disappears, another worker can take over. A late result from the first worker must not overwrite the accepted result from the second.

There is a second failure window after the result is saved but before the research library acknowledges it. I record the pending delivery alongside the result. A retry carries the same event identity, so the library can recognize a delivery it has already accepted.

After one recovery I checked that five unfinished tasks completed under their original identities. That test answered a question about continuity. It said nothing about whether the investment hypotheses were right.

## Evidence the planner cannot see

The planner revisits the same development history and adapts its questions. A narrow statistical test on one frozen comparison cannot certify all the choices the planner made to arrive there. For an independent check, I freeze the question and candidate before sending them to a separate verifier. It keeps its own record. The search process cannot read the private outcomes or use them as rewards.

A later date alone does not make evidence fresh. Someone must also establish that the observations were unavailable to the search. If that condition is missing, I report a historical comparison and leave the forward question open.

The system automates research through historical simulation and review. I kept strategy promotion and live orders outside its authority. The evidence here concerns the design and operation of a research system. It establishes no out-of-sample investment advantage.

---

I have omitted the implementation, signal definitions, search settings and portfolio rules. The risk example is illustrative. The task counts come from two engineering reviews of my system. The blocked sale illustrates a dependency in the simulator. I used AI assistance to organize this design report. [Download the design brief (PDF)](/factor-research-design.pdf) or [see my other research systems](/research/).
