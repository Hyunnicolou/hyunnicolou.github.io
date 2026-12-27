"""Sixteen echo taps. No network, model service or audio output.

Python 3.12 and NumPy 2.2.6. Use the public Speech Commands mini archive
and the AIR_wav_files.zip inside the RWTH Aachen AIR v1.4 download.

    python room_memory.py mini_speech_commands.zip AIR_wav_files.zip plan.json

All coefficients, placements, scores, pair identities and comparisons are
rebuilt. Each saved digit represents two decisions. The low bit records
a correct stable-path decision, the high bit a correct delayed-path decision.
Only the three saved choices are read from the plan. No provider calls are
repeated. See the accompanying protocol for sampling and limitations.

https://www.tensorflow.org/tutorials/audio/simple_audio
https://www.iks.rwth-aachen.de/en/research-new/tools-downloads/databases/aachen-impulse-response-database/
"""

import argparse
from collections import defaultdict
import io
import json
from pathlib import Path
import random
import wave
from zipfile import ZipFile

import numpy as np


DEV = ("booth", "office")
TEST = ("meeting", "lecture", "stairway")
WIDTHS = (16, 8, 4, 2, 1)
ALL = tuple(map(str, WIDTHS)) + ("full",)
WINDOWS = ("near_32", "quiet_32", "near_8", "near_64")
TAPS, LENGTH, SHIFT, BLOCK, FS = 16, 2560, 48, 1024, 16000
HISTORY = LENGTH - 1 + SHIFT
SEED, EXPLORATION, CONFIRMATION = 74319, 64, 128
LABELS = {"down", "go", "left", "no", "right", "stop", "up", "yes"}


def need(test, msg):
    if not test:
        raise ValueError(msg)


def pcm(z, name, rate, width):
    size = z.getinfo(name).file_size
    need(44 < size < 400000, "Unexpected audio member")
    with wave.open(io.BytesIO(z.read(name))) as f:
        need(
            (f.getframerate(), f.getnchannels(), f.getsampwidth()) == (rate, 1, width),
            "PCM format",
        )
        data = f.readframes(f.getnframes())
        need(len(data) == width * f.getnframes(), "Truncated PCM")
    if width == 2:
        return np.frombuffer(data, dtype="<i2").astype(np.float64)
    need(width == 3, "Expected 24-bit input")
    b = np.frombuffer(data, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
    v = b[:, 0] + 256 * b[:, 1] + 65536 * b[:, 2]
    return (v - (v >= 2**23) * 2**24).astype(np.float64)


def room_name(room, number):
    need(room in DEV + TEST and number in (1, 2, 3), "Unexpected room selection")
    extra = "_90_logsweep" if room == "stairway" else ""
    return f"air_{room}_0_1_{number}{extra}.wav"


def response(z, room, number):
    raw = pcm(z, room_name(room, number), 48000, 3)
    need(len(raw) > 3 * LENGTH + 48, "Short room response")
    k = np.arange(-48, 49)
    window = np.hanning(97) * np.sinc(0.3 * k)
    ref = np.convolve(raw[: 3 * LENGTH + 48], window / window.sum(), "same")[
        0 : 3 * LENGTH : 3
    ]
    peak = float(np.max(np.abs(ref)))
    need(peak > 0, "Silent room response")
    return np.rint(ref * (16384 / peak)).astype(np.int64)


def assignments(z):
    pool = defaultdict(list)
    for name in sorted(z.namelist()):
        if name.startswith("mini_speech_commands/") and name.endswith(".wav"):
            _, word, file = name.split("/")
            need(word in LABELS and "_nohash_" in file, "Invalid command label")
            pool[file.split("_nohash_")[0]].append(name)
    people = sorted(pool)
    need(len(people) == 1750 and sum(map(len, pool.values())) == 8000, "Speech corpus")
    rng = random.Random(SEED)
    rng.shuffle(people)
    ids = people[: 2 * (EXPLORATION + CONFIRMATION)]
    need(len(set(ids)) == 384, "Speaker reuse")
    chosen = [rng.choice(pool[k]) for k in ids]
    pairs = list(zip(chosen[::2], chosen[1::2]))
    return tuple(pairs[:EXPLORATION]), tuple(pairs[EXPLORATION:])


def excerpt(z, name, playback):
    x = pcm(z, name, FS, 2)
    need(0 < len(x) <= FS, "Invalid command length")
    x = np.pad(x, (0, FS - len(x)))
    starts = np.arange(256, 705, 16) * 16
    samples = x[starts[:, None] + np.arange(BLOCK)]
    energy = np.sum(samples * samples, axis=1)
    first = starts[np.argmax(energy)]
    need(energy.max() > 0, "Empty overlap")
    return x[first - (HISTORY if playback else 0) : first + BLOCK]


def stimuli(archive, confirmation):
    with ZipFile(archive) as z:
        pairs = assignments(z)[int(confirmation)]
        far = np.stack([excerpt(z, f, True) for f, _ in pairs])
        near = np.stack([excerpt(z, n, False) for _, n in pairs])
    return far, near


def select(h, width, via_sums=False):
    """Disjoint blocks. A block can start at any sample, including the last valid start."""
    need(type(width) is int and width in WIDTHS and len(h) >= TAPS * 2, "Block width")
    squares = h.astype(np.int64) ** 2
    if via_sums:
        prefix = np.r_[0, np.cumsum(squares)]
        scores = prefix[width:] - prefix[:-width]
    else:
        scores = np.convolve(squares, np.ones(width, dtype=np.int64), mode="valid")
    used = np.zeros(len(h), bool)
    for _ in range(TAPS // width):
        if via_sums:
            ok = np.flatnonzero(scores >= 0)
            start = ok[np.argmax(scores[ok])]
            scores[max(0, start - width + 1) : start + width] = -1
        else:
            mask = np.lib.stride_tricks.sliding_window_view(used, width).any(1)
            start = np.argmax(np.where(mask, -1, scores))
        need(not used[start : start + width].any(), "Duplicate coefficient")
        used[start : start + width] = True
    indices = np.flatnonzero(used)
    need(len(indices) == TAPS, "Stored coefficient count")
    return indices


def render(x, h, indices):
    """Verify exact integer outputs on the 64 ms window and its delayed copy.

    Even 2560 contributions of 32768 * 16384 fit exactly in binary64.
    The 8192-point transform is long enough for the entire linear convolution.
    """
    start = LENGTH - 1
    template = np.zeros_like(h)
    template[indices] = h[indices]
    if len(indices) == LENGTH:
        time = np.array(
            [np.convolve(v, template.astype(np.float64), "valid") for v in x]
        )
    else:
        time = np.zeros((len(x), BLOCK + SHIFT))
        for idx in indices:
            time += h[idx] * x[:, start - idx : start - idx + BLOCK + SHIFT]
    need(x.shape[1] + LENGTH - 1 <= 8192, "Transform length")
    freq = np.fft.irfft(np.fft.rfft(x, n=8192) * np.fft.rfft(template, n=8192), n=8192)
    freq = freq[:, start : start + BLOCK + SHIFT]
    need(
        float(np.max(np.abs(freq - time))) < 0.25
        and np.array_equal(time, np.rint(freq)),
        "Fourier and direct convolution disagree",
    )
    return time[:, SHIFT:], time[:, :BLOCK]


def paired(e, q, noise, n):
    """Use two algebraically equivalent decisions. The stable template wins ties."""
    a, b = (v[:, :n] for v in q)
    e0, e1 = (v[:, :n] for v in e)
    decisions = []
    for y in (e0 + noise[:, :n], e1 + noise[:, :n]):
        l0 = np.sum((y - a) ** 2, axis=1)
        l1 = np.sum((y - b) ** 2, axis=1)
        delta = np.sum((2 * y - a - b) * (b - a), axis=1)
        need(
            np.isfinite(delta).all() and np.array_equal(l0 > l1, delta > 0),
            "Residual and projection decisions disagree",
        )
        decisions.append(l0 > l1)
    stable, jump = decisions
    encoded = (~stable).astype(int) + 2 * jump.astype(int)
    impossible = np.sum((e1 - e0) * (b - a), axis=1) <= 0
    need(not np.any(impossible & (encoded == 3)), "Wrong ordering control")
    return "".join(map(str, encoded)), int(impossible.sum())


def one_path(h, x, near):
    full = np.arange(LENGTH)
    actual = render(x, h, full)
    # Both orientations use exactly the same near waveform and scaling.
    scale = 2 * np.linalg.norm(actual[0], axis=1) / np.linalg.norm(near, axis=1)
    need((scale > 0).all() and np.isfinite(scale).all(), "Overlap level")
    noise = near * scale[:, None]
    quiet = np.zeros_like(noise)
    results = {}
    for name in ALL:
        if name == "full":
            ids = full
            prediction = actual
        else:
            width = int(name)
            ids = select(h, width)
            need(
                np.array_equal(ids, select(h, width, True)),
                "Tap selection disagreement",
            )
            prediction = render(x, h, ids)
        cells = {}
        for condition in WINDOWS:
            prefix, ms = condition.split("_")
            code, impossible = paired(
                actual, prediction, noise if prefix == "near" else quiet, int(ms) * 16
            )
            cells[condition] = code
            if condition == "near_32":
                cells["wrong_order"] = impossible
        results[name] = {
            **cells,
            "energy": int(np.sum(h[ids] ** 2)),
            "positions": ids.tolist() if name != "full" else [],
        }
    return results


def measure(speech, air, *, confirmation=False):
    rooms = TEST if confirmation else DEV
    x, near = stimuli(speech, confirmation)
    paths = []
    with ZipFile(air) as z:
        need(
            len(z.namelist()) == len(set(z.namelist())) == 344,
            "Use AIR v1.4 WAV archive",
        )
        for room in rooms:
            for i in (1, 2, 3):
                paths.append(
                    {
                        "room": room,
                        "position": i,
                        "scores": one_path(response(z, room, i), x, near),
                    }
                )
    validate_paths(paths, confirmation)
    return paths


def validate_paths(paths, confirmation):
    rooms = TEST if confirmation else DEV
    count = CONFIRMATION if confirmation else EXPLORATION
    need(
        [(s["room"], s["position"]) for s in paths]
        == [(r, i) for r in rooms for i in (1, 2, 3)],
        "Wrong room or response ordering",
    )
    for path in paths:
        need(set(path) == {"room", "position", "scores"}, "Unexpected path record")
        rules = path["scores"]
        need(set(rules) == set(ALL), "Missing tap policy")
        for key, v in rules.items():
            need(
                set(v) == set(WINDOWS) | {"energy", "wrong_order", "positions"},
                "Unexpected data",
            )
            need(
                type(v["energy"]) is int
                and 0 < v["energy"] <= rules["full"]["energy"] <= LENGTH * 16384**2,
                "Energy range",
            )
            ids = v["positions"]
            need(
                isinstance(ids, list)
                and len(ids) == (0 if key == "full" else TAPS)
                and all(type(k) is int and 0 <= k < LENGTH for k in ids)
                and sorted(set(ids)) == ids,
                "Bad coefficient positions",
            )
            if key != "full":
                w = int(key)
                need(
                    all(ids[i + w - 1] - ids[i] == w - 1 for i in range(0, TAPS, w)),
                    "Block structure",
                )
                need(v["energy"] <= rules["1"]["energy"], "Strongest taps lost energy")
            for cell in WINDOWS:
                codes = v[cell]
                need(
                    type(codes) is str
                    and len(codes) == count
                    and set(codes) <= set("0123"),
                    "Paired cell coverage",
                )
            wrong = v["wrong_order"]
            need(
                type(wrong) is int
                and 0 <= wrong <= count - v["near_32"].count("3")
                and wrong <= count - v["quiet_32"].count("3"),
                "Impossible pair count",
            )
        need(
            rules["full"]["quiet_32"] == "3" * count, "Unrestricted silent-near control"
        )


def summary(paths):
    counts = {}
    for name in ALL:
        codes = [p["scores"][name] for p in paths]
        flat = {cell: "".join(v[cell] for v in codes) for cell in WINDOWS}
        main = flat["near_32"]
        counts[name] = {
            "n": len(main),
            "stable": main.count("3") + main.count("1"),
            "jump": main.count("3") + main.count("2"),
            "both": main.count("3"),
            "wrong_order": sum(v["wrong_order"] for v in codes),
            "windows": {k: v.count("3") for k, v in flat.items()},
        }
    return counts


def contrast(paths, candidate, baseline="16"):
    """The same ordered speech pairs are reused across every path in a split."""

    def panel(name):
        return np.array(
            [[c == "3" for c in p["scores"][name]["near_32"]] for p in paths], dtype=int
        )

    a, b = panel(candidate), panel(baseline)
    gains = (a - b).sum(0)
    return {
        "n": int(a.size),
        "selected": int(a.sum()),
        "contiguous": int(b.sum()),
        "gains": int((a > b).sum()),
        "losses": int((a < b).sum()),
        "both": int((a * b).sum()),
        "neither": int(((1 - a) * (1 - b)).sum()),
        "difference": int(gains.sum()),
        "speech_pairs": {
            "positive": int((gains > 0).sum()),
            "negative": int((gains < 0).sum()),
            "tie": int((gains == 0).sum()),
        },
    }


def check_choices(choices):
    need(isinstance(choices, list) and len(choices) == 3, "Missing recorded decisions")
    for c in choices:
        need(
            type(c) is dict
            and set(c) == {"block", "forecast"}
            and type(c["block"]) is int
            and c["block"] in WIDTHS[1:]
            and type(c["forecast"]) is int
            and c["forecast"] in (-1, 0, 1),
            "Unexpected model choice",
        )


def assemble(development, confirmation, choices):
    validate_paths(development, False)
    validate_paths(confirmation, True)
    check_choices(choices)
    a, b = summary(development), summary(confirmation)
    chosen = str(choices[-1]["block"])
    tune = max(ALL[:-1], key=lambda k: a[k]["both"])
    by_room = {}
    for room in TEST:
        rows = [p for p in confirmation if p["room"] == room]
        by_room[room] = {"counts": summary(rows), "paired": contrast(rows, chosen)}
    return {
        "study": "room-memory-v1",
        "choices": choices,
        "best_development": int(tune),
        "development": a,
        "confirmation": b,
        "primary": contrast(confirmation, chosen),
        "by_room": by_room,
        "development_paths": development,
        "confirmation_paths": confirmation,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("speech", type=Path)
    parser.add_argument("air", type=Path)
    parser.add_argument("plan", type=Path)
    args = parser.parse_args()
    plan = json.loads(args.plan.read_text())
    need(plan["id"] == "room-memory-v1", "Wrong protocol")
    choices = plan["choices"]
    check_choices(choices)
    dev = measure(args.speech, args.air)
    reserved = measure(args.speech, args.air, confirmation=True)
    print(json.dumps(assemble(dev, reserved, choices), allow_nan=False))


if __name__ == "__main__":
    main()
