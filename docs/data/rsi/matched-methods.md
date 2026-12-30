# Five optimizer updates per student

## Scope

The recursive self-improvement question is whether a gain in one round improves the next round of self-improvement. This study measures one teacher-to-student transfer. The new student never acts as a teacher. The task distribution stays fixed throughout. My separate research question about self-evolution concerns learning from feedback in an open environment.

## What I set out to measure

If I change the teacher that proposes visual puzzles, how much does a new student learn from six of the puzzles? The primary contrast is the student trained from the fitted teacher minus the student trained from the frozen teacher at update five. Each source goes through the same filter. It is a comparison of two ways of supplying training data. Any difference can include a change in topics, answer quality, difficulty, duplication, or the length of the training completions.

I recorded the comparison at 02:48 UTC on 30 December 2026, before fitting any main teacher or observing a new test score. The earlier experiment and the feasibility draw informed the design. Both stay outside the transfer estimates. The plan was time-stamped locally. There was no external preregistration.

### A restart before the first fit

A temporary runtime ended during the first exploratory draw. Its log showed two blocks of 200 proposals. I could not recover those examples. I discarded that partial attempt and restarted all main draws. At 03:39 UTC, before the main teacher fits, I documented the move to two A100 GPUs and added four replication seeds. The earlier feasibility run had used a T4 with FP16. All main and replication results come from BF16 runs.

The primary seeds are 1729, 2268, 3019 and 4272. The replication uses 5021, 6176, 7547 and 8462. It repeats the training procedure on the same evaluation items. Each cohort keeps its own denominator. No replication seed replaces a failed primary seed. I also report the union as a descriptive summary. These three estimates overlap.

## Reconstruct a pair

The base model is [Qwen3-VL-4B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct/tree/ebb281ec70b05090aa6165b016eac8ec08e71b17). I use the same base weights in all three roles. The proposer writes programs. A frozen solver answers the puzzles they produce. A fresh student learns from the solver’s completions. The proposer never supplies an adapter to the student.

In each pair the two teachers share the prompt schedule and the random seeds for sampling code, drawing a figure and producing answers at the same proposal position. Distinct texts can consume randomness differently. Each seed entails its own exploration, teacher adapter, training-pool draw and student initialization. I reverse the order of the arms for the even seeds. An item, optimizer update or checkpoint is never an extra training replicate.

Each prompt asks for one visual question, programmatically calculated answer and PNG illustration. The eight themes are bar comparisons, line graphs, geometry, object counting, set or table logic, scientific plots, documents and process diagrams. Code sampling uses temperature 0.85, top-p 0.95 and up to 1,024 output tokens. The renderer accepts a restricted set of Python operations, a valid PNG, a nonempty question and an answer. It blocks network access and rejects attempts to save arbitrary files. Passing does not certify that the answer is correct or that the labels are legible.

Within a pool I discard a later puzzle if its lowercased question repeats, or if the theme, reference answer and image signature all match. The signature thresholds a 12 by 12 grayscale thumbnail at its own mean. I keep the first occurrence in generation order and count every rejection. For the transfer pool this runs across all three blocks for each teacher.

### Fit the teacher

I draw 560 exploration prompts per seed, 70 per theme. For each distinct runnable puzzle, the frozen solver samples six answers at temperature 0.6. A puzzle with one to five correct answers gets weight 1.5. A puzzle with six gets 0.5. I shuffle each set and keep all mixed puzzles. For m mixed puzzles, I retain up to max(1, floor(m/3)) easy ones. If none are mixed I keep every easy puzzle. I shuffle the retained examples together once. The target is the selected program. There is no student test reward.

I present this list twice, update after every eight examples and include a final partial batch if needed, scaling each example by one eighth throughout. Each teacher has its own cosine schedule starting at 0.00002. The number of teacher steps can vary with yield. The other teacher always keeps the original weights.

### Build two pools

A separate frozen-model pilot at seed 907 produced five eligible groups from 400 attempts. The rule set in advance used 1,200 attempts for at least four groups, 1,600 for two or three and 2,000 otherwise. I use the first 400 of 1,200 per arm to compare yield at the historical budget. Each block of 400 has 50 prompts per theme. I never add more draws to rescue a shortfall.

The first six solver samples use temperature 0.6. At least one must pass. The next six use temperature 0.8 and separate seeds. At least one must pass and at least one must fail. Both draws use top-p 0.95 and a 1,024-token limit per answer. I score the second set against the same reference, without requiring the first draw to be mixed. For numeric tasks the scorer accepts a 5% relative tolerance where the task requests relaxed accuracy. For text tasks with normalized edit similarity, the pass threshold is 0.85. Other task scores must reach 0.999.

I preserve every attempt in the yield comparison. A transfer contrast requires both pools to supply six distinct eligible puzzles. For each source I sample six uniformly without replacement using the same draw seed. I keep the shortest correct and shortest incorrect response to each puzzle by character count, breaking ties by generation order. This selection changes the historical training recipe deliberately.

### Reading the failure counts

Each matched row pairs attempts by prompt. In `updated_only_routes`, the updated teacher's program passed and the frozen teacher's program failed. The categories describe the failed program. In `frozen_only_routes` the roles reverse. The integer `permission_error_with_output_assignment` counts programs that raised a permission error and also contained an assignment involving the output target. This diagnostic records co-occurrence. It cannot establish which operation raised the error.

### Fit both students

I copy the initial low-rank weights back before training each student and check exact equality. I reset the optimizer state. Each student sees one full batch of 12 examples at each of five updates. The six positive examples have weight +1 and the six negative examples −0.25. All gradient projection is off. Checkpoints two and five come from one trajectory. I use the fixed schedule without early stopping or checkpoint selection.

For teacher and student, let ℓ be the vector of completion log probabilities under the current model and ℓ₀ the frozen reference on the same tokens. The per-example loss is

    −w × mean(ℓ) + 0.025 × mean(clip(ℓ − ℓ₀, −2.5, 2.5)²).

The gradient is averaged over a nominal batch. I clip its norm at 1. Both adapters use rank 32, scale parameter 64 and no dropout. I adapt the query, key, value, attention-output, gate, up and down projections. I use AdamW with weight decay 0.01. The learning rate at update j of K, counted from one, is the initial rate times 0.1 + 0.45 × (1 + cos(π × (j − 1) / K)). The student starts at 0.000012 with K = 5. The total training sequence limits are 1,536 for the teacher and 2,048 for the student. Only completion tokens enter the loss. I retain effective token counts and truncations because fixed update counts still allow different amounts of text.

For each completion I measure the change in mean log probability per token from the frozen reference. I subtract the average shift for incorrect completions from that for correct ones. I recompute this difference on each student’s own examples after updates two and five. It measures fit on material seen during training.

### Compute and verification

I used a single 40 GB A100 for each pair, with two pairs running in parallel. Seeds 1729, 4272, 5021 and 8462 stayed together on one device. The other four stayed together on the second device. The software stack included Python 3.10, PyTorch 2.9, vLLM 0.11.2, Transformers 4.57.3 and PEFT 0.18.0. Training used scaled dot product attention, the fused AdamW implementation, a frozen BF16 base and 66,060,288 FP32 parameters in each adapter. The language layers alone received adapters.

Both initial student workers spent several minutes in the frozen image patch convolution. I interrupted them before the first optimizer update or saved checkpoint. A faster linear implementation changed some BF16 values in a synthetic comparison, so I kept the stock convolution. Within one student fit I reused an output only when the full input bytes, shape, strides, type, device and frozen parameters matched. I ran the original convolution again on the first cache hit in each fit and required bitwise agreement. The remaining layers still run for every example. Across the 16 students, I observed 96 unique inputs within fits and 1,440 repeat requests, including 16 rechecks. This reduced the number of native calls in the recorded student fits from a nominal 1,536 to 112. The selected puzzles, order and update schedule stayed fixed.

Generation used prefix caching and CUDA graphs for decoding. I ran text-only code generation separately from the image solver. The two paired generators used identical request limits, 128 concurrent sequences, a 4,096-token batch budget and a 2,048-token context. The multimodal path used 112 sequences, an 8,192-token batch budget and a 6,144-token context. Capped generations remain in their original denominators.

My first check for teacher routing failed because this inference backend left an optional response field empty. No paired proposals had been emitted. I checked the adapter identifier and path on submission to the engine, confirmed the live adapter registry, and repeated the preflight on eight separate prompts for every fitted teacher. A base pass before and after each adapter exposed numerical variation in a few log probabilities. I kept the fits and the sampling rules fixed. The magnitude and sign of the changes played no role in selection.

Two older dataset caches failed the row-count check. I used the pinned public data instead and verified each selected image before resizing. The [exposure audit](https://hyunnicolou.github.io/data/rsi/exposure-check.json) counts the examples and optimizer updates that actually reached training. It also checks selected images for exact held-out pixel matches and counts identical normalized question strings. Identical wording alone can describe different diagrams. Neither check found a match for the 119 selected teacher examples or 96 student puzzles. All 16 students completed five updates of twelve examples each, with no truncated training sequences.

## Two evaluations on separate tasks

### Eight fixed public suites

I reconstruct the historical shuffled order of each suite using Python’s random.Random with the string `bm_order_2026_` followed by the suite name below. For ScienceQA I first retain rows with an image. I verify the 3,200 historical evaluation identifiers and reference answers. I exclude the first 550 positions in every suite, covering 150 development and 400 earlier test examples. I then take the first 128 remaining usable items per suite in the listed order. An identifier or exact RGB image already present in the exclusion set or the new selection is ineligible. For the text suite I check the case-folded question after collapsing whitespace instead of the image. These tests cannot exclude paraphrases, visually similar items or overlap with pretraining.

| Suite name | Public data revision | Split used | Score |
| --- | --- | --- | --- |
| MathVista | [AI4Math](https://huggingface.co/datasets/AI4Math/MathVista/tree/2b6ad69445fbb5695c9b165475e8decdbeb97747) | testmini | Accuracy |
| ChartQA | [HuggingFaceM4](https://huggingface.co/datasets/HuggingFaceM4/ChartQA/tree/b605b6e08b57faf4359aeb2fe6a3ca595f99b6c5) | test | Relaxed accuracy |
| DocVQA | [lmms-lab-encoder](https://huggingface.co/datasets/lmms-lab-encoder/DocVQA/tree/539088ef8a8ada01ac8e2e6d4e372586748a265e) | DocVQA validation | ANLS |
| AI2D | [lmms-lab-encoder](https://huggingface.co/datasets/lmms-lab-encoder/ai2d/tree/c83a9b9692933aff8349157c88a413df9d02c4e5) | test | Accuracy |
| MMBench | [lmms-lab-encoder](https://huggingface.co/datasets/lmms-lab-encoder/MMBench/tree/56ba1af8954932c4804bd3f522e05ed96e63b654) | English dev | Accuracy |
| TruthfulQA | [truthfulqa](https://huggingface.co/datasets/truthfulqa/truthful_qa/tree/741b8276f2d1982aa3d5b832d3ee81ed3b896490) | multiple-choice validation, MC1 | Accuracy |
| MMStar | [Lin-Chen](https://huggingface.co/datasets/Lin-Chen/MMStar/tree/bc98d668301da7b14f648724866e57302778ab27) | mmstar.parquet | Accuracy |
| ScienceQA_IMG | [derek-thomas](https://huggingface.co/datasets/derek-thomas/ScienceQA/tree/f18b0a70359ebfb41f658fd564208d0355b013f4) | test with images | Accuracy |

These are study-specific subsets. I use the scores only for within-study comparisons. I include supplied hints, keep existing options where applicable and shuffle TruthfulQA options deterministically per item. Images above 589,824 pixels are reduced proportionally before the model processor. The student receives the image when available, the question and any choices. It must return one option letter or a short exact answer inside answer tags, with no explanation. I use greedy decoding capped at 64 output tokens, including any capped or malformed outputs in the denominator. The earlier experiment allowed reasoning. Absolute scores from the two protocols need separate interpretation.

The scorer first tries the final tagged answer and then boxed, explicitly introduced or final-line answers. Multiple-choice tasks require the correct extracted letter. Numeric MathVista answers have a relative tolerance of 0.001. ChartQA uses 0.05. The scorer handles explicit percentages and decimal conversion for percentage questions. DocVQA uses the best normalized Levenshtein similarity over references, setting similarity below 0.5 to zero. I average item scores within each suite and give all eight suites equal weight. On each device I score the unadapted model before and after the sequence of student adapters. The common anchor in the tables comes from the first device’s initial pass. The [inference audit](https://hyunnicolou.github.io/data/rsi/anchor-check.json) compares both initial passes, both repeats and the within-device changes. It also computes both students’ gains against their own device’s initial score. Subtracting the same base from both sides of a pair leaves the student gap unchanged. An unchanged base is a useful diagnostic, although it cannot rule out variation in adapted models. Neither base pass adds an independent seed.

### Matched pictures

Following the idea of [complementary pictures in VQA](https://arxiv.org/pdf/1612.00837#page=7), a separate generator fixes 16 pairs for each of eight visual families, with seed 41039. Each pair has identical wording and choices and opposite answer keys. I check that all 256 pictures differ, that each paired prompt agrees and that the keys reverse. The score is one if both answers are correct and zero otherwise. An always-identical response earns zero on that pair. I resample whole pairs within each family. This controlled probe tests a restricted form of sensitivity to visual changes. Its templates differ from the teacher programs and it carries no weight in the public benchmark average.

I also compare the base solver with and without images on the 12 selected problems per pair. Each fifth-step student attempts all 12. These checks use greedy decoding and the solver prompts capped at 1,024 tokens. The students trained on six of those questions each. I keep these diagnostics apart from tests on held-out data.

A single AI reviewer sees a shuffled subset of training images and questions with the reference answers, programs and source arms hidden. Within each pair I draw the same three of six positions in each arm uniformly, then shuffle all selected tasks with seed 31507. The reviewer records a proposed answer when possible and rates the task as clear, ambiguous, insufficient or unreadable before a scoring pass. I report grading agreement and readability separately. Either the puzzle, the scorer or the reviewer can be wrong. No reviewed problem changes a batch or a test result.

Before opening the packet I defined a clear task as one that supports a single defensible answer. Ambiguous tasks admit different reasonable interpretations. Insufficient tasks omit information needed for an answer. Unreadable tasks have information obscured by cropping, overlap or illegible marks. A problem can be clear even when the wording gives away the answer. I leave a response blank when a single answer cannot be recovered. These conventions guide a single reviewer. They do not provide a measure of agreement between reviewers.

## Uncertainty and decision rule

For seed s and checkpoint k I subtract matched item scores, average within each suite, average those eight differences and multiply by 100. I then average equally over eligible seeds. All reported gaps use percentage points. The central comparison is at update five. Update two and the change from two to five are secondary. I also compare each student source with the untouched base. I never pick the checkpoint or suite that happens to favor a teacher.

For the main 95% interval I use 20,000 paired bootstrap draws. I resample whole seed pairs, then independently resample items within each fixed suite. In a draw every model and checkpoint uses the same item counts, and every suite uses the same seed counts. I take the 2.5th and 97.5th percentiles. The generator is NumPy default_rng with seed 617451. The paired-image analysis applies the same calculation to whole pairs within fixed families. I follow the distinction between seed and test-sample variation in [MultiBERTs](https://arxiv.org/pdf/2106.16163#page=7). The number of independent fits limits how well the interval represents other seeds.

I chose 0.5 percentage points as a useful gain, roughly one additional full credit per 200 equally weighted answers. A lower limit above zero supports a positive direction. A lower limit above +0.5 would support a useful gain. I apply the mirror rule for losses. I would call a difference small only with the entire interval strictly inside ±0.5. An interval crossing zero can still leave important effects plausible.

I report a seed-only Student t interval and enumerate sign flips of the seed means as sensitivity checks. The latter assumes sign symmetry with items held fixed. With four nonzero pairs the smallest possible two-sided sign-flip p-value is 0.125. I also omit one seed or suite at a time. These small-sample checks and per-suite differences do not replace the prespecified primary comparison.

## Recalculate the public results

Save [paired.py](https://hyunnicolou.github.io/data/rsi/paired.py), [matched-patterns.json](https://hyunnicolou.github.io/data/rsi/matched-patterns.json) and [visual-patterns.json](https://hyunnicolou.github.io/data/rsi/visual-patterns.json) together. Use Python 3.10 or later with NumPy. I used NumPy 2.2.6. The links above refer to the primary seeds. For the other cohorts, save the corresponding score profiles in separate directories.

| Cohort | Public suites | Visual pairs | Training and inference summaries |
| --- | --- | --- | --- |
| Primary | [Profiles](https://hyunnicolou.github.io/data/rsi/matched-patterns.json) | [Profiles](https://hyunnicolou.github.io/data/rsi/visual-patterns.json) | [Tables](https://hyunnicolou.github.io/data/rsi/matched.json) |
| Replication | [Profiles](https://hyunnicolou.github.io/data/rsi/validation/matched-patterns.json) | [Profiles](https://hyunnicolou.github.io/data/rsi/validation/visual-patterns.json) | [Tables](https://hyunnicolou.github.io/data/rsi/validation/matched.json) |
| Combined | [Profiles](https://hyunnicolou.github.io/data/rsi/pooled/matched-patterns.json) | [Profiles](https://hyunnicolou.github.io/data/rsi/pooled/visual-patterns.json) | [Tables](https://hyunnicolou.github.io/data/rsi/pooled/matched.json) |

Run these commands from a folder containing the two profiles, the analysis file and [stability.py](https://hyunnicolou.github.io/data/rsi/stability.py).

    python3 -B paired.py matched-patterns.json
    python3 -B paired.py visual-patterns.json
    python3 -B stability.py matched-patterns.json
    python3 -B stability.py visual-patterns.json

Within each suite a row contains the frequency followed by every model’s score on the same item, in the order in `models`. Equal profiles are combined. The rows preserve pairing without exposing evaluation identifiers, questions or responses. Their order is lexicographic. The script expands those counts and reconstructs the estimates and intervals. This release supports recalculation of the results. It contains no model checkpoints or training material.

The stability script counts items with gains, losses or both across seeds. It also tracks how the sign of the student gap changes between steps two and five. I do not treat these item counts as independent training replicates. The counts of correct and incorrect answers on training puzzles, and the masked review, describe the selected material. They never enter the benchmark average.
