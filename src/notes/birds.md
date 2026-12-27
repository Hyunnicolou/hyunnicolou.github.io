---
title: "What Happens to the First Bird When a Model Learns the Next?"
description: "In fine-grained recognition, a small patch of feathers can separate two classes. An incremental learner has to keep that distinction alive."
topic: "Vision"
tags: ["class-incremental learning", "attention"]
date: 2026-12-27
order: 3
draft: false
---

Picture two similar birds. Most of the image tells you that both are birds. A patch near the eye might be the best clue to which species you’re looking at.

Now suppose a classifier has already learned those two species. We introduce more species in a later training stage and ask it to recognize every class it has seen. What happens to its ability to tell the first two apart?

This was the problem behind my first-author [paper in *Electronics*](https://doi.org/10.3390/electronics10232987) with Guanqiu Qi, Shuiqing Xie and Xiangyuan Li. We called the network TBAL-Net.

## Give the classifier a second view

One branch sees the whole object. The other examines regions selected by an attention module. The first view preserves context. The second lets a small visual detail occupy more of the input.

The catch is that a fine-grained classifier trained on a fixed set of classes and an incremental learner face different problems. The incremental learner has to preserve distinctions between the old classes as the set of possible answers grows. A feature that helps distinguish the newest species might be useless for separating the earlier ones.

We evaluated the approach on CUB-200-2011, FGVC-Aircraft and Stanford Cars. The common thread is the level of detail required to separate close neighbors. The model had image labels for training, without a human pointing out the useful parts of each object.

## A diagnostic I’d add today

I’d save the predictions for the same held-out images of those first two birds after each training stage. Then I’d split the errors into two groups.

- The model still chooses one of the original species, but it confuses them with each other.
- The model assigns an old image to a newly introduced species.

Those errors suggest different follow-up experiments. In the first case, I’d compare which local regions the model selects before and after the update. In the second, I’d inspect the scores assigned to old and new classes before changing the attention module.

This is a proposed diagnostic. The original paper describes the experiments we ran, and the [public implementation](https://github.com/Hyunnicolou/Two-branch-attention-learning-for-fine-grained-class-incremental-learning) contains the training code.

---

Jiaqi Guo, Guanqiu Qi, Shuiqing Xie and Xiangyuan Li. [Two-Branch Attention Learning for Fine-Grained Class Incremental Learning](https://doi.org/10.3390/electronics10232987). *Electronics* 10(23), 2987, 2021.
