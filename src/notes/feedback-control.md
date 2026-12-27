---
title: "Two Programs Improve. Only One Reads the Feedback."
description: "Both score four, six, then eight out of eight. Change the task and the programs finally disagree."
topic: "Evaluation"
tags: ["self-improvement", "controls", "experiments"]
date: 2026-12-27
order: 5
draft: false
dataFigure: "control"
---

Suppose an agent makes four correct decisions out of eight. After a round of feedback it gets six right. After another round it gets all eight right.

What would convince you that the agent used the feedback?

I built a tiny example in which you can inspect every decision. There is no language model here. I want to isolate what a rising score can establish before interpreting a much noisier training run.

## The task

There are eight boxes, numbered 1 through 8. A box passes inspection if its number is at or below a hidden threshold. Both programs start by accepting boxes 1 and 2.

The first program counts missed passes and false passes. It moves its threshold toward the correct value by at most two positions per round. The second program ignores all feedback and increases its threshold by two each time.

Set the target to six. The two programs choose exactly the same boxes in every round. Even a record of every prediction would leave their update rules indistinguishable on this task.

<!--figure-->

## Change the target, keep the programs

Now set the target to two. Both programs start with a perfect answer. The program using feedback stays there. The fixed schedule keeps increasing its threshold and introduces new errors.

The fixed schedule was deliberately chosen to fit the first example. That’s enough for a counterexample. It establishes that the original performance trace has more than one explanation. It tells us nothing about how often an arbitrary fixed schedule would do this well.

## Where I’d use this control

In an experiment on self-improvement, I’d keep the task distribution and evaluation budget explicit. I’d give a fixed baseline the same opportunities to propose and test changes. Then I’d use fresh tasks on which the candidate update rules predict different actions.

Even evidence that feedback changed the actions would leave a second question. Did the system learn a better way to improve, or did an unchanged update rule work as designed?

[Run the eight-box example in Python](/examples/feedback_control.py). The script reproduces the predictions and tests both targets using the standard library.
