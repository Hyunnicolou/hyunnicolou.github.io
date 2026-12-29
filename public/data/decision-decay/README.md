# When decisions go stale

**Jiaqi Guo · 29 December 2026**

[Interactive study](https://hyunnicolou.github.io/decay/) · [Six-page brief](https://hyunnicolou.github.io/decay-research-brief.pdf) · [Reading lists](https://hyunnicolou.github.io/decay/#notes) · [Analysis plan as first published](https://github.com/Hyunnicolou/hyunnicolou.github.io/blob/928b496a736a8a295f49314c0f02f52c6015dacf/public/data/decision-decay/protocol.md)

Which intervention would recover a lost advantage? I compare two decisions on the same evidence, record both the repairs and the damage, then ask what each change is worth. An exact example shows why the performance curve alone can leave the cause unidentified.

| Question | Comparison | Evidence |
| --- | --- | --- |
| [Which link failed?](https://hyunnicolou.github.io/decay/#mechanisms) | Three ways to reduce directional agreement, then one reset at a time | [Enumeration](channels.json) |
| [Does hiding an old action help?](https://hyunnicolou.github.io/decay/#replay) | Replace one token in the same transcript, with 768 paired cases per checkpoint | [Main replay](agent.json), [sensitivity](stress.json), [earlier RSI](prior.json) |
| [Why do perfect runs disappear?](https://hyunnicolou.github.io/decay/#paths) | Rotate the same questions through eight positions and keep going after errors | [Trajectories](paths.json) |
| [What does a newer signal repair?](https://hyunnicolou.github.io/decay/#ranks) | Compare the same 435 industry pairs each month, 1966–2025 | [Ordering](panel.json), [spreads](margins.json) |
| [Would it pay to update?](https://hyunnicolou.github.io/decay/#alpha) | Change the comparator, transaction charge and return model | [Costs](panel.json), [intercepts](exposure.json) |

The main 1.5B replay lost 11.98 percentage points after masking. The smaller checkpoint gained 12.50. The fresh ranking gained 1.11 points of ordering credit over the six-month ranking. After adding momentum to a five-factor model, the gross intercept difference was +0.73 basis points per month with a 95% interval of −4.70 to +6.13. Each result applies to its own design. There is no estimate of a universal half-life.

## Reproduce on Google Colab

1. [Open in Colab](https://colab.research.google.com/github/Hyunnicolou/hyunnicolou.github.io/blob/main/public/data/decision-decay/colab.json) or [download the notebook from the study](https://hyunnicolou.github.io/decay/#evidence). This directory also stores the same notebook as [colab.json](colab.json). If using the raw file, save it as `decision-decay.ipynb`.
2. If you downloaded the file, choose **File → Upload notebook** in [Google Colab](https://colab.research.google.com/). Read the cells and choose a fresh T4 runtime before the full run. The first two sections also work on CPU.
3. Run the cells in order. Section 1 checks an embedded snapshot. Section 2 enumerates the exact example and rebuilds the public-data checks. Sections 3–4 download the public checkpoints and run inference. Section 5 compares new results with the snapshot. The GPU sections consume compute time and download several gigabytes.
4. Check the source vintage, active library versions, reported intervals and comparison drift. A passing arithmetic check alone cannot establish replication.

The notebook creates a temporary work directory. `agent.py` writes the synthetic response table there for `stress.py`. The other intermediate files are summary tables. No Drive mount or account key is needed. Reconnecting to a different runtime can erase the temporary files. Run the market scripts together to keep the source vintage fixed.

The recorded CPU environment used Python 3.13.18, NumPy 2.4.6 and SciPy 1.16.3. The GPU run used a Tesla T4, PyTorch 2.14.1+cu130 and Transformers 5.24.1. Model revisions are in [cases.py](cases.py) and [stress.py](stress.py). Hardware, batch order and numerical precision can move near-ties. One of 146 decisions changed in the planned batch check on the smaller checkpoint. I kept the original estimate and report the sensitivity runs.

## Audit without downloading weights

From this directory run `python3 -B verify.py` with Python assertions enabled. This reads the eight included tables without network access. Alternatively, save the [combined results](https://hyunnicolou.github.io/data/decay.json) and pass their path as the first argument to [verify.py](verify.py). The checks reconcile the replay, survival denominators, ranking credits and return differences. Published floating-point summaries are rounded to 15 decimal places. The scripts compute at their native precision. Most fractional estimates in JSON use unit scale. Multiply by 100 for percentage points or 10,000 for basis points.

## What was planned

The [original plan](protocol.md) and [case generator](cases.py) were posted before scoring. The two primary estimates are the zero-gap mask contrast on Qwen2.5 1.5B and the age-zero minus age-six ordering contrast. Each has its own 4,000-draw percentile interval. The first resamples 96 complete case blocks. The second resamples circular blocks of 24 months, with every industry in each month kept together.

The [path experiment and factor adjustments](extension.md), [representation checks](stress.md), spread decomposition and direct contrast between calendar halves are exploratory. The eight-turn comparison resamples 32 sets together with their rotations and mirrors. A case interval describes variation under the case generator. It cannot measure variation across model families. There is no correction across the exploratory comparisons.

## Scope and reuse

The [French Data Library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html) revises its history. These results use the October 2026 vintage. Both calendar halves are retrospective. Charges on purchases and sales are illustrative. There is no price impact, live trading or capacity estimate. The downloader reads the public source directly. This package contains no source return histories, proprietary signals, production logs or customer records.

The [earlier RSI pilot](https://hyunnicolou.github.io/notes/rsi-when-to-edit/) contributes published aggregates. The [factor research project](https://hyunnicolou.github.io/notes/automated-factor-research/) motivates separating a signal from a portfolio decision. The two new empirical tests use synthetic routing choices and public industry portfolios. The study page discloses AI assistance. Independent replication is welcome.

Suggested citation — Guo, Jiaqi (2026). *When decisions go stale*. Geo’s Research Notes. [Study, methods and results](https://hyunnicolou.github.io/decay/).
