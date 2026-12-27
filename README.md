# Geo’s Research Notes

[Read the journal](https://hyunnicolou.github.io/) · [Research and code](https://hyunnicolou.github.io/research/) · [RSS](https://hyunnicolou.github.io/rss.xml)

English notes by Jiaqi Guo on speech interaction, inference, computer vision and model evaluation. Built with Astro and Markdown. The pages, fonts and illustrations are static and can be read without an account.

## Run locally

Use Node.js 24 or a version supported by the pinned Astro release.

```sh
npm ci
npm run dev
```

`npm test` builds the pages in `docs/` and checks links, feed membership and the exported benchmark data. `npm run preview` serves the build locally. GitHub Pages serves the committed `docs/` directory on the main branch.

Articles live in `src/notes/`. A note needs a title, description, topic, ISO date and `draft: false` for publication. A single featured article leads the home page. Draft filtering controls the generated pages only. Every file committed to this repository is public.

## Reproduce the examples

The examples use the Python 3.9+ standard library. They run without model weights, audio recordings or network access.

```sh
python3 -B public/examples/duplex_timing.py
python3 -B public/examples/packet_replay.py
python3 -B public/examples/feedback_control.py
python3 -B tests/examples.py
```

The timing model and eight-box task are teaching examples. The [packet replay](https://hyunnicolou.github.io/notes/voice-interruptions/) uses synthetic PCM buffers. Two 20 ms frames are already committed at cancellation. The experiment tests one late packet under three policies and ten arrival times. `A` marks old audio, `B` marks new audio, and `.` marks silence. The [replay CSV](https://hyunnicolou.github.io/packet-replay.csv) reports the duration of all A frames separately from the endpoint of the first run and the endpoint of the last A frame. Use `python3 -B public/examples/packet_replay.py --json` to regenerate the values in `src/data/packet-replay.json`.

The Voxtral figure, [CSV](https://hyunnicolou.github.io/voxtral.csv) and table are derived from the [published measurements](https://github.com/Hyunnicolou/fp8-kv-audio-llm/blob/68b236383ac23c06e650d5a5bce84ab27a2bb118/data/throughput_sweep.json) by Guo Jiaqi, Sun Ying, Wu Yue and Guo Fengyi. Values were selected, relabelled and reformatted. The measurement data are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Credits

Libre Caslon Display and Source Serif 4 are distributed under their respective SIL Open Font Licenses, included in `public/fonts/`. The cover is an AI-generated illustration of a sound wave. It does not encode measurements. The English notes and example code were prepared with AI assistance. Research acknowledgements and links to the original work appear alongside the relevant articles.
