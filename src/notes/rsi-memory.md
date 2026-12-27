---
title: "Four Labels Brought Back a Skill"
description: "Two frozen classifiers went from 46.30% to 91.78% on a digit task. Four labels told a selector which classifier to read."
topic: "RSI"
tags: ["recursive self-improvement","memory","retrieval","continual learning","ridge regression","digits","update rule","task context","control"]
date: 2026-12-27
order: 13
draft: false
dataFigure: "rsi"
---

Show me a handwritten 3. In task A I should say 3. In task B the correct answer is 8. You could show me the same pixels a thousand times and I’d still need to know which game we were playing.

I used this deliberately unfair task to see how much of a learning curve I could get after I stopped training. The answer was a jump from 46.30% to 91.78% accuracy with four labeled examples.

## Giving the same image two answers

I used the [UCI handwritten digits dataset](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits) and kept the original split by writer. In each of eight shuffled orders I used 3,600 training images from 30 writers. The 1,797 test images came from 13 other writers. I reused them across orders.

I alternated ten blocks of 360 training images. In A, the label was the original digit. In B, I added five modulo ten. At evaluation I scored every image under both labelings with equal weight.

A classifier that sees only pixels has a hard ceiling of 50% here. Whatever it says, at least one of the two answers will be wrong. A low score on this test, by itself, tells me very little about forgetting.

| Where I stored and read the examples | Final accuracy |
| --- | ---: |
| One shared classifier | 44.94% |
| Two classifiers, random assignment and readout | 44.69% |
| Two classifiers, correct task during training and readout | 91.78% |
| Same trained pair, read the other classifier | 0.73% |

The last row is the intervention I find most useful. I could make a trained system look almost completely broken just by swapping which of two stored classifiers supplied the answer.

## What was actually changing?

I used recursive ridge regression on the 64 pixel features scaled by 1/16, plus an intercept. The regularization coefficient was one. Each classifier kept an inverse design matrix **P** and a weight matrix **W**, initialized to the identity and zero respectively. With a feature column **x** and a one-hot target **y**, the update was

```text
k = P x / (1 + xᵀ P x)
W ← W + k (yᵀ − xᵀ W)
P ← P − k (xᵀ P)
```

The two double-precision arrays occupy 39,000 bytes per classifier. They both change during fitting, even without backpropagation. Two classifiers double that storage, which is why I included the random-assignment control at the same capacity.

## Four labels, no weight updates

I froze the two correctly trained classifiers. For each new task I took labeled examples from the unused part of that order’s training pool. Whichever classifier matched more of those labels got to answer the entire test set. Ties went to A. With zero examples the system always chose A.

<!--figure-->

With four labels from the current task the selector chose the right classifier in all 208 cases. Those cases came from eight orders, 13 calibration groups per order and two possible tasks. They shared the same test images. When I averaged over calibration tasks chosen independently of the actual task, accuracy stayed near 46%. The labels were telling the selector where to look.

## What if neither stored answer works?

For an exploratory follow-up, I took each frozen classifier in turn and undid B’s known training shift when necessary. Then I compared three rules, each given four calibration labels. The first could select only a shift of zero or five. The second could vote on any of ten shifts. The third also tried reversing the digit before shifting it.

| True rule | Two shifts | Ten shifts | Add reversals |
| --- | ---: | ---: | ---: |
| Original two shifts | 91.78% | 91.78% | 91.78% |
| Eight unseen shifts | 0.93% | 91.78% | 91.78% |
| Reverse, then shift | 14.63% | 18.76% | 87.93% |

For example, under the new rule “add two,” a 3 should yield 5. Neither stored shift can turn a correctly recognized 3 into 5. I had to give the selector a larger menu. Adding reversals doubled the menu again, to 20 options.

I supplied every one of those choices. The system learned which choice fit the labels. It never had to invent the family of rules that made the task solvable. That distinction led me to count [every decision rule in a software experiment](/notes/rsi-two-bits/).

---

Data from E. Alpaydin and C. Kaynak, [Optical Recognition of Handwritten Digits](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits), UCI Machine Learning Repository, 1998, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I introduced the artificial label mappings and computed the scores shown here.
