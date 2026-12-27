---
title: "A Real Citation Can Still Leave a Claim Unproven"
description: "Two sentences about a museum sound like enough evidence for a simple answer. One word changes the verdict."
topic: "Agents"
tags: ["retrieval", "evaluation", "citations"]
date: 2026-12-27
order: 4
draft: false
dataFigure: "citations"
---

I build research agents that search across documents and produce answers with citations. To test the final step, I’d give an agent all the evidence it needs to admit what it doesn’t know.

Here’s a fictional museum with two lines on its website.

> Student admission is free on Wednesdays.
>
> The museum stays open until 9 pm on Fridays.

A visitor asks, “As a student, can I visit for free at 7 pm on Friday?”

Both passages are relevant. A retrieval system could return both, and an answer could cite both, while still giving the wrong advice.

<!--figure-->

## What I would score

I’d give the answer credit for identifying the Friday closing time and the day on which the student offer applies. I’d give it separate credit for pointing out that neither passage states Friday’s student price. The visitor can check the ticket page before travelling.

A confident “no” also goes beyond the evidence. The Wednesday offer doesn’t rule out a second offer on Friday. That distinction disappears if an evaluator allows only yes or no.

## Separate retrieval from reasoning

For a small evaluation I’d run the same question twice. First provide both passages directly. Then ask the system to retrieve its own evidence. A failure with the passages already in view is a reason to inspect how the answer is composed or judged. A failure confined to the second run is a reason to inspect the passages that actually reached the model.

I’d then change one word in the source. If the student offer moves from Wednesday to Friday, the answer should change. If it stays the same, I want to know what the system is using instead of the evidence.

The museum and both passages are invented for this note. For a broader treatment of citation evaluation, see Gao and colleagues’ [ALCE paper](https://aclanthology.org/2023.emnlp-main.398/).
