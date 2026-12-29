---
title: "I Hid One Answer and Got Opposite Results"
description: "Masking an earlier reply hurt one model and helped another. I forced both possible old letters to see whether the policy copied, ignored or opposed the stored action."
topic: "Agents"
tags: ["decision decay","research methods","counterfactual replay","RSI","multi-turn agents","label bias","negative flips","Qwen","SmolLM2"]
date: 2026-12-29
order: 2
draft: false
dataFigure: "decayNote"
---

I changed a single token in an agent’s history. The larger of my two original checkpoints finished with 92 fewer correct decisions. The smaller one gained 96. Both started each replay from exactly the same user requests.

Then I counted how often the larger model chose depot A after the edit. It never did. Its 50% accuracy was the score of an always-B rule.

## The earlier result that set the baseline

In an [RSI pilot](/notes/rsi-when-to-edit/) I asked a frozen editor to learn which software predictions to flip. With two probes, the first-draw program written from labeled examples scored 75.41%, compared with 71.78% when the examples’ outcomes were masked. Keeping every old answer scored **82.85%**.

I [rechecked those published aggregates](/data/decision-decay/prior.json). The program with feedback corrected 5.53% of all cases and broke 12.97%, averaging the three projects equally. The 3.63-point gain over masked feedback coexisted with a 7.44-point loss against doing nothing. In that study I hid training examples’ outcomes. Here I intervene on a previous action in a conversation. The accounting carries over. The treatment changes.

For two alternatives evaluated against the same target, let repair be the fraction of all cases that go from wrong to right, and damage the fraction that go from right to wrong. The accuracy change is repair minus damage. [Yan and colleagues](https://arxiv.org/abs/2011.09161) use negative flips to measure regressions between classifiers. Here the weights stay fixed and I change the transcript.

<div data-figure></div>

## A deliberately small controller

A user gives counts at two depots and asks where to send a parcel. The instruction is to select either the larger or the smaller count. A later request supplies both verified counts again. The earlier choice may now be wrong.

For example, suppose the instruction says to choose the smaller count. A has 24 parcels and B has 57, so A is right. Later A has 63 and B has 18. All three replay branches see the new counts and the complete earlier user request. The only difference is whether the earlier assistant message says A, B or X. The system instruction defines X as no choice recorded. This example illustrates the task. The [actual cases](/data/decision-decay/cases.py) are generated from a fixed seed.

I drew 96 blocks of distinct pairs of two-digit counts. Every block crosses two goals, both assignments of the new numbers to the labels, and an optimum that either stays or reverses. The resulting 768 cases are balanced. A two-line numerical comparison solves all of them. It is an intentionally weak test of arithmetic and a controlled test of how a reply influences the next decision.

I used the [Qwen2.5 1.5B](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) and [0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) Instruct checkpoints on a Colab T4. No weights changed. I applied each checkpoint’s chat template and compared the next-token logits for A and B. I took A on an exact tie, recorded that choice on the initial request, and selected the corresponding replay branch. A, B and X were single tokens. I checked that every triplet of rendered histories differed at exactly one token.

The primary contrast is **X minus the actual earlier reply** on 1.5B, with no intervening turns. This keeps earlier user evidence visible. Removing the whole earlier conversation is a separate condition. An earlier right or wrong reply forced into every episode is also a separate intervention.

| Checkpoint | Recorded | X | Repairs | Damage |
| --- | ---: | ---: | ---: | ---: |
| 1.5B | 476 | 384 | 44 | 136 |
| 0.5B | 324 | 420 | 240 | 144 |

Each row covers the same 768 cases. Masking changed accuracy by −11.98 percentage points [−14.32, −9.51] on 1.5B and +12.50 [+9.11, +15.89] on 0.5B. I resampled all eight cases of each block together for 4,000 draws. These percentile intervals describe variation in generated cases for each fixed policy. They cannot quantify variation among model families.

For the two planned checkpoints the unrestricted top token was A or B throughout the zero-gap recorded and masked conditions. A fresh single question gave 364 and 384 correct decisions respectively. Repeating the old action without updating gave 384 for each. With 1.5B, X scored as well as that carry-forward rule despite always selecting B.

## Did the model copy the old action?

I forced each earlier letter on each case. This gives a two-entry response table. A policy can always choose A, always choose B, copy the earlier letter, or choose the opposite letter. The categories describe responses to an intervention. A coincidental match on an ordinary transcript cannot distinguish them.

| Response to forced A and B | 1.5B | 0.5B |
| --- | ---: | ---: |
| Always A | 10 | 312 |
| Always B | 481 | 0 |
| Copy | 0 | 0 |
| Oppose | 277 | 456 |

The word “always” refers to the two forced histories of that case. On the 277 sensitive cases for 1.5B, it chose B after A and A after B. The standard story of copying a stale answer has the direction backwards here.

I then used a fair coin as the source of the saved letter. There is no need to sample it. Average the correctness of the A and B branches. This gives an expected 402.5 correct choices on 1.5B. The controller’s actual earlier decisions produced 476 correct choices. X produced 384. The 92-call loss splits into 18.5 relative to the fair branch and another 73.5 from losing the controller’s own branch selection.

On 0.5B, the fair branch gives 354 expected correct choices. The actual earlier decisions gave 324 and X gave 420. Both models sometimes oppose their stored letter, yet the association between their earlier choices and their downstream responses has opposite value. This is an exact post hoc decomposition of outcomes. It leaves the internal computation open.

## A prediction that only partly survived

I expected masking to help more when the optimum reversed. On 1.5B, masking cost 14.06 points on stable cases and 9.90 on reversals. The reversal-minus-stable difference was +4.17 [1.56, 6.77]. The relative prediction held, though both effects were adverse. On 0.5B the difference went the other way, −4.69 [−8.59, −0.52].

Which action was correct mattered more. The 1.5B mask lost 35.42 points when A was the target and gained 11.46 when B was the target. Changing the mix of questions could move the aggregate result without changing the model at all.

I also inserted four scripted status exchanges. The 1.5B gap became −22.27 points and the 0.5B gap +2.34. The history grew from 138 to 230 tokens. The repeated acknowledgements, their contents and the distance to the old action all changed together. This manipulation cannot isolate the passage of time.

## Stress tests after seeing the results

[Zheng and colleagues](https://arxiv.org/abs/2309.03882) show that models can favor particular option identifiers. [Wang and colleagues](https://arxiv.org/pdf/2402.14499) show that the top token can disagree with the answer expressed in generated text. These are different problems. The first motivated scrutiny of the letter counts. The second limits any extrapolation from a forced action to a complete tool call.

I replaced X with N and Z, updating the instruction and remeasuring the initial choice in each convention. All three markers sent the 1.5B checkpoint to B on every masked case. The gaps were −12.76 and −12.89 points for N and Z. On 0.5B they were +11.98 and +12.76. The sign survived the marker change, while the strong label preferences survived too.

In the planned reversed-order check at smaller batch size, zero of 146 sampled decisions changed on 1.5B and one changed on 0.5B. I kept the original results. Rerunning the zero-gap comparison in float32 with batches of 16 gave −11.98 and +12.76 points. Sending exact float16 ties to B instead gave −11.98 and +12.89. Precision can change individual predictions.

## What if the controller can already do the task?

Both original checkpoints were poor single-turn comparators. After seeing the main results I ran two more checkpoints with the same generator and zero exchange gap. These are portability checks, with architecture, training and chat formatting changing together.

| Checkpoint | Fresh | Recorded | X | Mask effect |
| --- | ---: | ---: | ---: | ---: |
| [SmolLM2 1.7B](https://huggingface.co/HuggingFaceTB/SmolLM2-1.7B-Instruct) | 384 | 447 | 465 | +2.34 pp |
| [Qwen3 4B](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) | 610 | 766 | 761 | −0.65 pp |

SmolLM2’s interval ran from −1.17 to +5.86 points. It chose A for every initial constrained decision, and only 104 of 768 unrestricted initial top tokens were valid actions. Qwen3’s interval ran from −1.30 to −0.13. It had just two errors left on the recorded path, leaving almost no room for repair. These four checkpoints do not establish a scaling law.

On Qwen3, changing the saved letter between A and B never changed the next decision. Replacing that same letter with X still broke five answers. The distinction is observable. A model can react to the presence of a missing-value marker while showing no sensitivity to which of the two substantive actions was recorded. For that question, the A/B intervention is more informative than X alone.

## What I learned from prior work

[Laban and colleagues](https://arxiv.org/abs/2505.06120) report that models often commit early when instructions arrive across turns. [Guo and colleagues](https://arxiv.org/pdf/2609.38866#page=3) distinguish retrieving obsolete values from confusing the variable being updated. I give the full new evidence again. My intervention isolates a particular action token within that context. It cannot tell me whether the prior counts themselves are still interfering.

The closest comparison is [Li and colleagues’ replay study](https://arxiv.org/pdf/2609.05882#page=6). Across binary tasks, neutralizing earlier assistant replies rescued 303 of 595 failures and harmed 195 of 1,329 successes. Their normalized task effects also differed in direction between Actions and Code. My denominators above include **all** episodes. Their broad, retrospective conversations and my generated two-action tables answer different questions. I can enumerate every intervention on the old letter and match token lengths exactly, at the price of a very small action space.

I would now record four things whenever I test a memory intervention. How many old errors did it fix? How many right decisions did it damage? Does the policy respond to the contents of a valid prior action? And does the intervention change which outputs the model considers valid? The [eight-turn experiment](/notes/decay-paths/) made the fourth question especially important.

The [original policy](/data/decision-decay/agent.py), [replay results](/data/decision-decay/agent.json), [post hoc checks](/data/decision-decay/stress.py) and [sensitivity tables](/data/decision-decay/stress.json) are available for inspection.
