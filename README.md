# Geo’s Research Notes

[Read the journal](https://hyunnicolou.github.io/) · [Research and code](https://hyunnicolou.github.io/research/) · [RSS](https://hyunnicolou.github.io/rss.xml)

English notes by Jiaqi Guo on speech interaction, inference, computer vision and model evaluation. Built with Astro and Markdown. The pages, fonts and illustrations are static and can be read without an account.

## Voice agent reliability

[Try a timed-out write](https://hyunnicolou.github.io/voice-agents/) · [Standalone GitHub project](https://github.com/Hyunnicolou/voice-agent-reliability) · [Release v1.0.0](https://github.com/Hyunnicolou/voice-agent-reliability/releases/tag/v1.0.0) · [Tables](public/data/voice-agents.json) · [Research brief](https://hyunnicolou.github.io/voice-agents-research-brief.pdf)

A Python controller benchmark separates intent, evidence for a write, tool execution and playback. A blind retry left 26 correct task states that failed the full check. The public code reconstructs the ten control tables on 128 synthetic episodes. The model pilot and four LoRA fits have separate aggregate checks. The [training analysis](https://hyunnicolou.github.io/notes/voice-lora/) follows a single changed classification.

The [standalone project](https://github.com/Hyunnicolou/voice-agent-reliability) includes the Python CLI, an inspection tool for paired histories, the protocol, and CSV results by scenario. The [reproduction guide](https://github.com/Hyunnicolou/voice-agent-reliability/blob/v1.0.0/docs/reproduction.md) covers the source release and offline wheel.

The earlier [single-file version](public/data/voice-agents/) remains available for existing readers. From this journal checkout, use Python 3.10+ to check those downloads.

```sh
python3 -B public/data/voice-agents/check.py public/data/voice-agents.json --replay
python3 -B -m unittest discover -s public/data/voice-agents
```

## Run locally

Use Node.js 24 or a version supported by the pinned Astro release.

```sh
npm ci
npm run dev
```

`npm test` builds the pages in `docs/` and checks links, feed membership and the exported benchmark data. `npm run preview` serves the build locally. GitHub Pages serves the committed `docs/` directory on the main branch.

Articles live in `src/notes/`. A note needs a title, description, topic, ISO date and `draft: false` for publication. A single featured article leads the home page. Draft filtering controls the generated pages only. Every file committed to this repository is public.

## FP8 audio inference

[Manuscript and code](https://github.com/Hyunnicolou/fp8-kv-audio-llm) · [Release v1.0.0](https://github.com/Hyunnicolou/fp8-kv-audio-llm/releases/tag/v1.0.0) · [Results](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/v1.0.0/results/README.md) · [Reproduction guide](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/v1.0.0/docs/reproduction.md)

A block calculator and 17 result tables separate H100 throughput, A100 capacity controls and word error sensitivity.

The [nine English notes](https://hyunnicolou.github.io/fp8/) start with the corrected H100 throughput sweep. Follow the separate A100 runs through matched cache budgets, prefill delays, numerical controls, calibration and transcription scoring. The [four-page brief](https://hyunnicolou.github.io/fp8-research-brief.pdf) links to each note. All interactive comparisons work with scripts off.

[Download the tables](https://hyunnicolou.github.io/data/fp8.json) and the [offline verifier](https://hyunnicolou.github.io/data/fp8/check.py). With Python 3.10 or newer, use `python3 -B check.py fp8.json` in the download folder. From a built checkout use the following command.

```sh
python3 -B docs/data/fp8/check.py docs/data/fp8.json
```

The verifier checks arithmetic on aggregate data. Reconstructing the request traces, recomputing the uncertainty intervals or generating transcripts requires data outside this release. Public H100 data by Guo Jiaqi, Sun Ying, Wu Yue, and Guo Fengyi are [licensed under CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I selected, reorganized and compared measurements from the [study archive](https://github.com/Hyunnicolou/fp8-kv-audio-llm/tree/68b236383ac23c06e650d5a5bce84ab27a2bb118/data) and reported the A100 follow-ups separately.

## Full-duplex speech

[Full-Duplex Speech Lab](https://github.com/Hyunnicolou/full-duplex-speech-lab) · [Release v1.0.0](https://github.com/Hyunnicolou/full-duplex-speech-lab/releases/tag/v1.0.0) · [Results](https://github.com/Hyunnicolou/full-duplex-speech-lab/blob/v1.0.0/results/README.md) · [Reproduction guide](https://github.com/Hyunnicolou/full-duplex-speech-lab/blob/v1.0.0/docs/reproduction.md)

Replay late packets, inspect nine adapter fits and check bounds on errors that match the playback word.

The [seven-part series](https://hyunnicolou.github.io/duplex/) links the [original listening example](https://hyunnicolou.github.io/notes/full-duplex-speech/#mixture) to training, alignment, inference, synthesis and deployment. The [four-page brief](https://hyunnicolou.github.io/duplex-research-brief.pdf) is a short reading route. The derived tables combine existing public measurements and explicitly labeled arithmetic examples. The offline checker reads the build output without a model or audio.

```sh
python3 -B docs/data/duplex/check.py docs/data/duplex.json
```

## Public research index

Each series includes a GitHub repository, pinned release, source ZIP, results, protocol and reproduction guide. The series order and article slugs are stable across these links.

[research-index.json](https://hyunnicolou.github.io/research-index.json) lists the published notes, canonical links, topics, summaries, series order and downloadable briefs. It is generated from the same collection as RSS. Version 1 uses a string slug as the key for each note. Read its canonical URL for the full argument and references.

## Recursive self-improvement

[RSI Controls](https://github.com/Hyunnicolou/rsi-controls) · [Release v1.0.0](https://github.com/Hyunnicolou/rsi-controls/releases/tag/v1.0.0) · [Results](https://github.com/Hyunnicolou/rsi-controls/blob/v1.0.0/results/README.md) · [Reproduction guide](https://github.com/Hyunnicolou/rsi-controls/blob/v1.0.0/docs/reproduction.md)

Enumerate all 16 rules in the two-probe task and check controls from six studies, including the negative results.

The [matched teacher study](https://hyunnicolou.github.io/notes/rsi-teacher/) tests one transfer in a possible recursive loop. Across eight training pairs the fitted teacher produced more eligible puzzles in seven, but its student finished ahead in only one. The [interactive comparison](https://hyunnicolou.github.io/rsi/#matched), [one-page brief](https://hyunnicolou.github.io/rsi-teacher-transfer.pdf) and [methods](public/data/rsi/matched-methods.md) document the main result and a replication on the same held-out items. Learning from feedback in an open environment belongs to [a separate question about self-evolution](https://hyunnicolou.github.io/research/#self-evolution).

Use Python 3.10+ and NumPy to reproduce the estimates from paired score counts. The primary and replication files represent distinct training seeds. The pooled file reuses both sets.

```sh
cd public/data/rsi
python3 -B paired.py matched-patterns.json
python3 -B paired.py validation/matched-patterns.json
python3 -B paired.py pooled/matched-patterns.json
python3 -B stability.py pooled/matched-patterns.json
```

The [six research notes](https://hyunnicolou.github.io/rsi/) include pilot comparisons that lost to a simpler method. The [three-page brief](https://hyunnicolou.github.io/rsi-research-brief.pdf) links to the notes and the evidence tables. The six original analyses were retrospective. The follow-up used a plan recorded before the main teacher fits. The [aggregate data](public/data/rsi/) omit unpublished test materials, model transcripts and raw logs.

From the repository root, to check the original six tables offline, use Python 3.10 or later. The first command reads the six separate files. The second reads the combined [download](https://hyunnicolou.github.io/data/rsi.json) produced by the site build.

```sh
python3 -B public/data/rsi/check.py
python3 -B public/data/rsi/check.py docs/data/rsi.json
```

The checks cover paired score differences, the finite policy rankings and project-balanced changes. They do not train a model or regenerate the original intervals. The interactive controls display archived measurements and work without JavaScript. The digit study uses the UCI [Optical Recognition of Handwritten Digits](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits) dataset by E. Alpaydin and C. Kaynak, 1998, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with synthetic label mappings. No images are included.

## A prospective test of echo shape

I recorded the [design and three forecasts](public/protocols/matched-residual-v1.json) before scoring the new mixtures. The [earlier speech experiment](https://hyunnicolou.github.io/notes/full-duplex-speech/) compared two errors with very different energies. This test holds residual energy fixed and gives each of 35 speaker pairs equal weight. The sample inventory and earlier results were known at design time. Training on the earlier data had started. The public record includes the ordered sample commitment and the SHA-256 values of the scoring programs. It contains no recordings or speaker IDs.

## Check the results

The [open lab](https://hyunnicolou.github.io/research/#open-lab) is a set of small, executable studies. Some test a choice made by a language model against a simpler rule. The models can be wrong. The protocols, comparisons and negative findings are part of the record.

Clone this repository and run this from its root with the Python 3.10+ standard library. The check works offline on the published JSON. It recomputes selected comparisons, such as paired wins minus losses, and raises an error if the underlying counts do not add up. It cannot verify how a recording was collected, judge the realism of a simulator or train a new model.

```sh
python3 -B public/examples/check_results.py
```

To rerun the open lab studies, use Python 3.12 with NumPy 2.2.6. The first command below runs checks that require no data download. The second also needs the [TensorFlow mini Speech Commands archive](https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip) and the [Free Spoken Digit Dataset v1.0.10 ZIP](https://github.com/Jakobovski/free-spoken-digit-dataset/archive/refs/tags/v1.0.10.zip). The measured-room test uses `AIR_wav_files.zip` inside [RWTH Aachen’s AIR v1.4 archive](https://www.iks.rwth-aachen.de/en/research-new/tools-downloads/databases/aachen-impulse-response-database/). Keep those three ZIP files intact. Place them outside the repository and give the program their locations.

```sh
python -B public/examples/reproduce.py
python -B public/examples/reproduce.py --speech ../mini_speech_commands.zip --digits ../fsdd-1.0.10.zip --air ../AIR_wav_files.zip
```

The runner invokes the local programs with the saved choices and checks the output against the published tables. It requires identical counts and allows an absolute difference of up to 1e-10 in peak logit errors. The synthetic programs and data readers are included. Each study documents any shared dependencies between the compared implementations. The speech archive also exercises an independent check for exact PCM duplicates, split membership and role balance. Training the full-duplex example is a separate step.

To repeat a single measurement, start with the program and inputs in the corresponding note. The source files are in [public/examples](public/examples) and the measured outputs in [public/experiments](public/experiments). The matching files in `docs/` are generated by the site build. Keep the originals intact when running a fresh experiment.

| Question | How to check it |
| --- | --- |
| [Can two identical mixtures require different answers?](https://hyunnicolou.github.io/notes/full-duplex-speech/#run-the-experiments) | Train the small speech model on the TensorFlow subset or run the attention and playback tests separately. The training run used Python 3.10, PyTorch 2.8 and NumPy 2.2.6 on CPU. |
| [When does subtracting a reference add energy?](https://hyunnicolou.github.io/notes/playback-reference-delay/) | Use the two independent calculations on the same archive. |
| [What happens when the path shifts?](https://hyunnicolou.github.io/notes/calibrating-playback-delay/) | Refit only on the calibration windows and score the later windows. |
| [Should a new estimate replace the old one?](https://hyunnicolou.github.io/notes/detecting-playback-delay-jumps/) | Keep the policy fixed and replay both outcomes for each pair. |
| [Can two speech prompts share a cache?](https://hyunnicolou.github.io/notes/same-tokens-different-speech/) | Run the sequence and single-token programs on the same numerical fixture. |
| [Does the position of a masker matter?](https://hyunnicolou.github.io/notes/moving-the-same-noise/) | Replay the recorded choices on the specified Free Spoken Digit Dataset release. |
| [Which sixteen echo taps would you keep?](https://hyunnicolou.github.io/notes/sixteen-echo-taps/) | Use the measured room responses with the speech archive. Check the gain and loss counts path by path. |
| [Does feedback have to identify the right failure?](https://hyunnicolou.github.io/notes/does-correct-feedback-help/) | Replay the saved proposals with both queue simulators. Compare fresh streams with the change in traffic patterns. |

## Reproduce the teaching examples

These shorter programs use the Python standard library. They run without model weights, recorded speech or network access.

```sh
python3 -B public/examples/duplex_timing.py
python3 -B public/examples/packet_replay.py
python3 -B public/examples/feedback_control.py
python3 -B tests/examples.py
```

The timing model and eight-box task are teaching examples. The [packet replay](https://hyunnicolou.github.io/notes/voice-interruptions/) uses synthetic PCM buffers. Two 20 ms frames are already committed at cancellation. The experiment tests one late packet under three policies and ten arrival times. `A` marks old audio, `B` marks new audio, and `.` marks silence. The [replay CSV](https://hyunnicolou.github.io/packet-replay.csv) reports the duration of all A frames separately from the endpoint of the first run and the endpoint of the last A frame. Use `python3 -B public/examples/packet_replay.py --json` to regenerate the values in `src/data/packet-replay.json`.

The Voxtral figure, [CSV](https://hyunnicolou.github.io/voxtral.csv) and table are derived from the [published measurements](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/data/throughput_sweep.json) by Guo Jiaqi, Sun Ying, Wu Yue and Guo Fengyi. Values were selected, relabelled and reformatted. The measurement data are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Credits

The unmodified [up](public/experiments/full-duplex-speech/up.wav) and [down](public/experiments/full-duplex-speech/down.wav) recordings come from [Speech Commands](https://research.google/blog/launching-the-speech-commands-dataset/) by Pete Warden, Google and contributors, via TensorFlow’s mini subset, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The browser demo mixes the two clips and subtracts a playback reference on demand. The source selection is in [envelopes.py](public/examples/envelopes.py).

Libre Caslon Display and Source Serif 4 are distributed under their respective SIL Open Font Licenses, included in `public/fonts/`. The cover is an AI-generated illustration of a sound wave. It does not encode measurements. The English notes and example code were prepared with AI assistance. Research acknowledgements and links to the original work appear alongside the relevant articles.
