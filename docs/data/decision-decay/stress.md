# Representation and numerical checks

These follow-ups are **post hoc**. I saw opposite masking effects on the two original checkpoints, an all-B masked response on the primary comparison and one change in the smaller checkpoint's batch check. None of these tests replaces a planned comparison.

- Hold the evidence fixed and change the missing-answer notation from X to N or Z. Change both the definition and its use. Remeasure the initial and recorded decisions under that definition. Compare the difference within each convention. Count first choices, A choices, unconstrained label coverage and repairs. A change across conventions includes the change to the system instruction.
- Keep X. Repeat the zero-tick comparison on SmolLM2 1.7B Instruct and Qwen3 4B Instruct 2507 using their own chat formatting. Include the fresh condition. This is a check on portability. Architecture, training, tokenization and capacity vary together.
- Rerun the original zero-tick comparison with single-precision arithmetic and smaller batches on both original checkpoints. Recompute the FP16 contrast with ties going to B, including the first reply. Use the public generator for each comparison.
- Partition the gap by comparing the two forced replies against X under a fair independent draw and under each controller's own earlier selection. Reconstruct the scores from the decision table. Inspect how often switching the stored letter switches the response, follows the letter or opposes it.

Keep the original 96 blocks, 4,000 draws and percentile intervals for the paired mask effect. These are descriptive sensitivity analyses, with no search for a winning checkpoint or prompt.
