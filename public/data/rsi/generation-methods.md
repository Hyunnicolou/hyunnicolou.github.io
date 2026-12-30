# Testing teacher succession over four generations

Jiaqi Guo · Methods and statistical replay

[Report](https://hyunnicolou.github.io/notes/rsi-generations/) · [Interactive results](https://hyunnicolou.github.io/rsi/#generations) · [Earlier single-transfer study](https://hyunnicolou.github.io/notes/rsi-teacher/)

## What carries over

At generation g the teacher writes a new set of visual puzzles. A frozen solver attempts them. A new student learns from a sample of the solver’s answers. In the succession policy the student’s **final adapter becomes the teacher adapter at g + 1**. The student that learns from those puzzles starts from the original base. The paths therefore differ in who supplies the curriculum. The model that generates candidate answers, the selection procedure and the student initialization policy stay fixed.

Let B denote the base, F the first fitted teacher, P the program-generation and screening procedure, and U the update of a fresh student. For seed s and generation g, use paired draws z and initialization i.

    D(s,g,a) = P(teacher(s,g,a), B, z(s,g))
    S(s,g,a) = U(B, D(s,g,a), i(s,g))

| Policy a | Teacher in G1 | Teacher in G2 | Teacher in G3 | Teacher in G4 |
| --- | --- | --- | --- | --- |
| Reset | B | B | B | B |
| Fixed | F | F | F | F |
| Succession | F | G1 student | G2 succession student | G3 succession student |

F is seed-specific. Fixed and succession use a **single** G1 pool, fit and first score per seed. Their first difference is exactly zero by design. There are 11 distinct student opportunities per seed, two in G1 and three in each subsequent generation. There are 132 opportunities over twelve seeds. The fixed teacher supplies new puzzles each time, so reusing F does not replay the same dataset. The new student never loads the previous student's weights, gradients or optimizer state. Student performance cannot accumulate through extra training steps on that same student.

The handoff changes roles. F learned to write programs. The students learned to answer questions. Thus the first handoff can incur a role-switch cost. The intervention combines that change with the ability of a succession teacher to supply useful material. It cannot isolate the contribution of every individual program. A same-role self-training loop, an accumulating optimizer or adaptation to external feedback would answer different questions.

## Design record

I committed the decision rule locally at 07:37 UTC on 30 December 2026. At 07:43 I changed one image-generation check after it rejected an entire form for a collision in one pair. Both events preceded the first model call of the retained run. I recorded the common-form endpoint comparison at 07:45 before student outcomes. The G2-to-G4 checks and base comparisons were added as descriptive diagnostics before student fitting. I planned a separate check on complete training histories from the start. I specified the conditional intervals after observing a training shortfall. After training ended, I added a stricter check on the number of puzzles screened. Scoring had started, but I had only inspected training records and worker progress. Both additions preceded my first look at student scores. The work had no external preregistration. The earlier matched experiment informed the task, budget and choice of measurements. It contributes no training seeds to these estimates.

Each of the following seeds identifies a complete run of all three policies.

    11003 11213 12409 13001 14011 15013
    16001 17011 18013 19001 20011 21013

I split the seeds across two identical devices, three from each row per device. Each seed stays on one device. In G2–G4 each device runs the six possible arm orders once per round, rotating the starting order for each seed. G1 omits the shared duplicate. I pair the prompt order, code and rendering seeds by proposal position, solver seeds by position and stage, puzzle-selection seed and adapter initialization within a seed and generation. Different outputs can consume randomness differently. Pairing does not guarantee identical draws or identical token counts.

## Upstream teacher fit

All roles use [Qwen3-VL-4B-Instruct at the fixed revision](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct/tree/ebb281ec70b05090aa6165b016eac8ec08e71b17).

1. Sample 560 candidate programs from B, 70 per theme. Screen a uniform sample without replacement from the distinct runnable puzzles, up to 64. Generate six answers per puzzle with B at temperature 0.6.
2. Retain puzzles with at least one answer that passes the generated scoring key. Split the pool into mixed groups with 1–5 successes and easy groups with six. With m mixed groups, shuffle them and combine all m with up to max(1, floor(m / 3)) shuffled easy groups. If m is zero, start with all easy groups. Shuffle the result and fill any remaining places from the unused solvable puzzles. Keep at most 12. Weight mixed examples by 1.5 and easy examples by 0.5.
3. Fit F to the selected program texts for two passes, accumulating eight examples per update at a peak learning rate of 0.000020. The number of updates is the ceiling of twice the selected count divided by eight. The last batch still uses eight as the gradient denominator. If no exercise qualifies, use B and record the shortfall.

The 6,720 founder proposals are a one-time upstream cost. Reset has no need for a trained founder. The comparison holds the recurring opportunity budget fixed and charges the founder separately.

## Per-generation budget

| Operation | Opportunity or cap per student |
| --- | --- |
| Propose | Three blocks of 400 prompts with 50 per theme per block |
| Run, validate and deduplicate | Process every attempt in proposal order |
| Sample for screening | Up to 96 distinct runnable puzzles, without replacement |
| Solve | Six answers at 0.6 and six independently sampled at 0.8 for each screened puzzle |
| Select | Exactly six eligible puzzles, without replacement, or record a shortfall |
| Train | One correct and one incorrect completion per puzzle, five full updates |
| Score | One primary pass on 1,024 items and one same-generation form of 128 pairs |

Proposals use temperature 0.85. Code and solver sampling use top-p 0.95 and an output limit of 1,024 tokens per sequence. The themes cover bar charts, lines, geometry, object counts, sets or tables, scientific plots, documents and process diagrams. A restricted renderer must produce a valid image, a nonempty question and an answer. I discard a later question if the lowercased wording repeats within the pool, or if its theme, answer and image signature all match an earlier one. The image signature compares each pixel of a 12-by-12 grayscale thumbnail to its mean. The test does not certify legibility or correctness.

Both answer draws run on every screened puzzle. To qualify, at least one answer in the first draw and between one and five in the second must pass. I sample six qualifying puzzles uniformly and keep the shortest passing and shortest failing text in each second draw. Ties use the first occurrence. Success is defined against the generated key using a score of at least 0.85 for normalized edit similarity or 0.999 otherwise. A flawed reference can therefore create mislabeled training data.

A shortfall means zero student updates, no resampling and no replacement seed. The base model serves as that student, including its next teaching turn where applicable. The policy estimate retains such cases. The complete-chain diagnostic restricts to seeds with a trained founder and the full student budget in every policy and round. I exclude a whole seed from this check if any of those conditions fails. Eligibility can depend on the teacher. The subset describes complete histories and cannot estimate how the missing fit would have turned out. The original decision always uses all twelve seeds.

A stricter check retains only the complete histories where every student pool also reached the screening cap of 96 puzzles. The two shorter pools were in succession at seeds 14011 (90 in G3) and 19001 (93 in G4). Both students trained. Removing those two entire histories from the eleven with complete training leaves nine. In that subset each student round has 1,200 proposals, 96 screened exercises, 1,152 solver answers, six selected questions and five optimizer updates. The histories still differ in actual token counts.

A reset student that misses its G2 fit does not teach G3. Holding every other observation fixed, replacing only this G2 score changes one of the six primary statistics, the slope against reset. If the replacement adds one percentage point to that student's G2 score, the estimated succession slope relative to reset rises by 0.1 / 12 points per generation. The weight of G2 in a four-round slope is −0.1 and the gap subtracts reset. Dropping an entire seed is a different operation because it removes its other observations as well.

Across the 132 distinct opportunities the student proposal budget is 158,400. Including the founders, the total is 165,120. Equal proposal counts, answer caps and optimizer steps for supported students allow different realized token counts, screening costs and runtimes. I make no claim of identical FLOPs.

## Student update

The base and visual encoder are frozen. I train 66,060,288 adapter parameters in FP32 with a BF16 base. Rank is 32, alpha is 64 and dropout is zero. The adapters target the attention query, key, value and output projections and the gate, up and down projections of the language layers. I restore and verify the initial adapter weights within each comparison and initialize AdamW from scratch.

For each example let L be the vector of log probabilities assigned to the observed completion tokens, and L₀ the corresponding values under the frozen base. I minimize

    −w × mean(L) + 0.025 × mean(clip(L − L₀, −2.5, 2.5)²).

Only completion tokens enter this loss. The signed weights are +1 for a passing answer and −0.25 for a failing answer. Every supported student takes five updates on the same 12 examples, with six of each sign in every batch. This is 60 example presentations and six distinct questions. The loss encourages an increase in the correct completions' log probability and a decrease for the incorrect ones. It does not optimize the next student's score.

AdamW uses weight decay 0.01, default betas 0.9 and 0.999, and gradient-norm clipping at 1. For update j of K, numbered from one, the learning rate is the peak multiplied by 0.1 + 0.45 × (1 + cos(π × (j − 1) / K)). The student peak is 0.000012. The total sequence caps are 1,536 for F and 2,048 for a student. I keep the final update, with no early stopping, checkpoint search or gradient projection. The training margin subtracts the mean per-token change relative to B for failing answers from the corresponding change for passing answers. I measure it on the training examples after updates two and five. The ledger reports the final margin.

Two 40 GB A100s ran separate seeds. The stack used Python 3.10.15, PyTorch 2.9.0, Transformers 4.57.3, PEFT 0.18.0, vLLM 0.11.2 and NumPy 2.2.6. Each worker checked device identity. I used scaled dot product attention, fused AdamW, batched inference and reuse of identical frozen visual patch projections within a fit. The first cached projection must match a fresh native computation exactly. The inference code checks the requested adapter at submission and verifies the active adapter registry.

## What the tests measure

**Common panel.** Every student gets the same 128 questions from each of eight public datasets, 896 visual items plus 128 text-only questions. I reuse the [previous selection and scoring rules](https://hyunnicolou.github.io/data/rsi/matched-methods.md). The panel was held out from training, and its earlier aggregate results were known when designing this study. It is a paired reference for these new seeds. It is not a fresh benchmark replication.

The selection skips the first 550 entries of each historical shuffled suite. I verified the selected row identifiers and image identities against the recorded selection. MathVista, AI2D, MMBench, TruthfulQA, MMStar and the image subset of ScienceQA use accuracy. ChartQA uses relaxed accuracy. DocVQA uses the best normalized edit similarity over answers, with similarities below 0.5 set to zero. I use equal weights over suites and seeds. The score is 100 times the mean on a zero-to-one scale. These are study subsets with direct-answer prompts. They are unsuitable for ranking models against official leaderboard results.

Greedy decoding requests one option letter or a short exact answer with a 64-token cap. I keep empty, capped and malformed answers in the denominator. The scorer tries the final tagged answer before its fallback extraction rules. I score the base before and after each device's student sequence, and repeat all 36 G4 slots in reverse order. The first student pass defines the primary score. The second pass diagnoses numerical or batching sensitivity and never replaces a result. Comparisons to the base use the average of its two initial passes paired by question.

**New matched pictures.** Each generation has a separate form with eight families of 16 pairs. Within a pair the wording and two answer choices stay the same. One visual quantity changes and the correct option reverses. Both answers must be correct for a point. A fixed answer to the wording earns zero on the pair. The construction draws on the complementary-image idea in [Goyal et al.](https://arxiv.org/abs/1612.00837). These are synthetic exercises from familiar families, so success does not establish transfer to novel task types.

I checked the 1,024 new images against one another, the previous 256 pictures and the visual portion of the primary panel. If a candidate conflicted with a prior drawing I redrew its whole pair while preserving the family, position and option order. The four forms needed 2, 6, 4 and 6 additional draws. I screened for collisions before model evaluation. I also compare selected training images with the evaluation images and count exact normalized wording matches. These checks cannot rule out semantic overlap or prior exposure during pretraining.

Each student answers its own round's form. Within-round policy differences are paired. A comparison of raw means across those forms would mix student change with item difficulty. To hold difficulty fixed, I use the two distinct G1 students and all three G4 students of every seed on **all 512 pairs**. The endpoint analysis reuses the original same-round observations exactly once. It adds 180 model-by-form evaluations and no optimization. No answer from either test affects the next teacher.

## Statistical decision

For each comparison I first subtract scores on matched observations. I report percentage points (pp). Each slope is the least-squares coefficient on generation with an intercept, using the weights −0.3, −0.1, 0.1 and 0.3 on G1 through G4.

I require all six lower ends of the pointwise two-sided 95% intervals to exceed zero for evidence of progressive advantage.

1. G4 succession minus G4 fixed.
2. G4 succession minus G4 reset.
3. G4 succession minus G1 succession.
4. Slope of succession minus fixed.
5. Slope of succession minus reset.
6. Slope of succession itself.

For practical materiality the first three lower ends must also exceed 0.5 pp. All six checks must pass together. This criterion does not require every individual trajectory to be monotone. Failure does not establish equivalence or rule out an effect in another setup. I also show seed-level wins, ties and losses, the two groups of six seeds, leave-one-out ranges, changes after G2 and the repeat pass. These diagnostics do not determine the decision.

I use 20,000 percentile bootstrap draws. For each draw I resample the twelve complete seed trajectories and independently resample questions within each suite. I apply the same question multiplicities to all seeds, generations and policies. For matched pictures the unit is a whole pair, resampled within form and family. The approach follows the crossed resampling logic in [Owen and Eckles](https://arxiv.org/abs/1106.2125). Intervals are approximate and pointwise. Twelve training seeds still give limited information about rare paths. Suites and task families are fixed. The draws do not represent uncertainty over arbitrary future tasks, training recipes or model families.

## Replay from the public files

Save [generation-counts.json](https://hyunnicolou.github.io/data/rsi/generation-counts.json) and [replay_generations.py](https://hyunnicolou.github.io/data/rsi/replay_generations.py) together. Use Python 3.10 or newer and NumPy. I used NumPy 2.2.6. The analysis requires no model, GPU, network or benchmark download.

```sh
python3 -B replay_generations.py generation-counts.json
python3 -B replay_generations.py generation-counts.json --json
```

The first command prints both sets of estimates and the decision. The second returns the underlying analysis as JSON. The bootstrap uses NumPy's default generator with seeds 913057 and 913058. For the complete training histories the corresponding seeds are 913059 and 913060. For histories that also reached the screening cap they are 913061 and 913062. The count file lists qualifying seeds in `complete_roots` and `screened_roots`, respectively. Each draw resamples the corresponding number of seeds with replacement, preserving the same paired structure, strata and questions. For each subset the replay prints six conditional comparisons on the common panel and three endpoint comparisons on the new pairs.

The script draws integer multiplicities in batches of 128 and uses linear interpolation for the 2.5th and 97.5th percentiles.

Within each stratum, a row of the count file starts with the frequency of a score pattern. The remaining values follow the array of named columns. G1 has no extra succession column. Its fixed student occupies both positions. The original item order, question, answer, image and generated text are absent. Joint patterns preserve within-question pairing. A list of means or a separate histogram for each arm would lose that information.

[generations.json](https://hyunnicolou.github.io/data/rsi/generations.json) includes the results plus training and verification summaries. [generations.csv](https://hyunnicolou.github.io/data/rsi/generations.csv) has 12 founder rows and 132 distinct student rows. In this file `runnable` counts programs that pass the renderer before duplicate removal, `unique` is the count after removal, and `first400` is the latter count for the first block. `screened` counts puzzles, `samples` counts individual solver answers, `eligible` counts the candidates that pass the selection rule and `used` counts selected puzzles. `prompt` and `completion` include repeated training presentations. `truncated` counts distinct encoded examples truncated before repeating them. `score_pct` is the common-panel score and `same_form_pct` refers only to that round's pictures. Blank student scores on founder rows are intentional.

Three descriptive counts compare each pool with reset and fixed within the same seed and round. The `identical` columns count identical full text completions at corresponding proposal positions, including failures. The `both_kept` columns count positions where both proposals ran and survived their own pool's duplicate filter. The two programs at such a position may differ. The `shared_used` columns count selected puzzles sharing normalized question text and identical evaluated RGB pixels, regardless of position. The last measure does not compare solver answers. These counts help locate divergence between the policies. Neither textual difference nor a passing program establishes educational value.

The public files reproduce score arithmetic, paired uncertainty and diagnostics. They cannot verify a generated label or refit the models. That would require the underlying program, solver and training artifacts.

## Additional diagnostics after reading the scores

I investigated two features of the results after seeing the main estimates. The following counts describe responses from this run. They do not enter the six-part decision.

### Did the answer change with the picture?

The forms randomize display order. I rejoined the two members of each pair by their original positions. Both options are identical across the two questions and exactly one letter is right on each side. The correct letter changes between the pictures.

I used the same multiple-choice extractor as in the original scoring pass. With two valid letters, there are only three outcomes. Repeating a letter earns one single-image point. Changing letters earns either two points (both right) or none (both wrong). The invalid column covers pairs where at least one side did not yield A or B. I retain them in every overall denominator. The single hits column counts correct individual answers, including a valid side of an invalid pair.

Each row below contains 6,144 pair responses, 12 runs × 512 pairs. The single-image denominator is 12,288. The G1 student trained by the first fitted teacher appears once.

| Student | Repeated | Both right | Both wrong | Invalid | Single hits |
| --- | ---: | ---: | ---: | ---: | ---: |
| G1 reset | 5126 | 900 | 94 | 24 | 6950 |
| G1 fixed and succession | 5109 | 910 | 101 | 24 | 6953 |
| G4 reset | 5109 | 917 | 93 | 25 | 6968 |
| G4 fixed | 5113 | 902 | 103 | 26 | 6943 |
| G4 succession | 5114 | 912 | 93 | 25 | 6963 |

The interactive breakdown uses the eight family rows for G4 succession. Each has 768 pair responses from 64 picture pairs × 12 seeds. Across all families, 2,587 gave A twice and 2,527 gave B twice.

| Family | Repeated | Both right | Both wrong | Invalid | Single hits |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bar gaps | 611 | 144 | 0 | 13 | 912 |
| Line changes | 633 | 135 | 0 | 0 | 903 |
| Missing angle | 683 | 58 | 27 | 0 | 799 |
| Object counts | 560 | 208 | 0 | 0 | 976 |
| Set regions | 680 | 40 | 48 | 0 | 760 |
| Scatter threshold | 686 | 75 | 7 | 0 | 836 |
| Table sums | 598 | 158 | 0 | 12 | 926 |
| Path weights | 663 | 94 | 11 | 0 | 851 |

The unconditional both-right rate divides that column by the first four counts combined. Accuracy among valid changes divides both right by the sum of both right and both wrong. That subset depends on the model's own behavior. It is unsuitable as a replacement for the unconditional measure. I counted the outcomes once from the paired scores and parsed choices, then checked them again against the original keys. The grouped count file retains the both-right indicator. The table above supplies the extra information about other response patterns.

### How often did a difference survive a second pass?

For each seed and question I compared succession with each control in G4. I repeated the calculation with the second pass of those same two students. A difference means unequal item scores, including partial-credit changes. These are counts of seed–question combinations out of 12,288, with the same questions repeated across runs. They are not independent trials.

| Control | Different on first pass | Different on repeat | Different on both | Sign reversed |
| --- | ---: | ---: | ---: | ---: |
| Fixed | 55 | 61 | 37 | 3 |
| Reset | 71 | 58 | 43 | 5 |

For a check from `generation-counts.json`, iterate over the rows of `anchor.profiles`. For each seed compute two differences. The first is G4 succession minus G4 control. For the second, use the same subtraction on the two columns ending in `-repeat`. Count a sign reversal if the product of the two differences is negative. Multiply each count by the frequency at the start of the row. The comparison includes any change due to decoding order or numerical execution. It cannot isolate those causes.
