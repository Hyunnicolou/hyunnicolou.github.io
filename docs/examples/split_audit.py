"""Check speaker grouping, padded PCM equality and role balancing without PyTorch.

Usage: python split_audit.py mini_speech_commands.zip > splits.json
Python 3.10+ standard library. Stores about 250 MiB of audio in memory to
compare exact padded samples across files. Nothing is extracted to disk.
Dataset by Pete Warden and contributors, Speech Commands (CC BY 4.0).
https://www.tensorflow.org/tutorials/audio/simple_audio
"""

import argparse
from collections import Counter, defaultdict
import io
import json
from pathlib import Path
import random
from statistics import median
import struct
import wave
from zipfile import ZipFile


WORDS = ("down", "up", "left", "right", "no", "yes", "stop", "go")
PARTS = ("train", "validation", "test")


def require(ok):
    if not ok:
        raise ValueError("Unexpected Speech Commands archive or pairing")


def load(archive):
    pcm_occurrences = defaultdict(list)
    rows, samples = [], []
    with ZipFile(archive) as z:
        clips = sorted(f for f in z.namelist() if f.startswith("mini_speech_commands/")
                       and f.endswith(".wav"))
        require(len(set(clips)) == len(clips) == 8000)
        for i, path in enumerate(clips):
            _, label, name = path.split("/")
            speaker, suffix = name.split("_nohash_")
            require(label in WORDS and speaker and suffix.endswith(".wav"))
            require(z.getinfo(path).file_size < 65000)
            with wave.open(io.BytesIO(z.read(path))) as f:
                require((f.getframerate(), f.getnchannels(), f.getsampwidth()) == (16000, 1, 2))
                pcm = f.readframes(16000)
                require(0 < len(pcm) == f.getnframes() * 2 <= 32000)
            samples.append(pcm.ljust(32000, b"\x00"))
            pcm_occurrences[samples[-1]].append(i)
            rows.append((speaker, WORDS.index(label)))
    return rows, samples, [ids for ids in pcm_occurrences.values() if len(ids) > 1]


def residual(samples, lag=160):
    """Post hoc, after seeing the pair scores. No classifier or new choices.

    The near speaker cancels in the error term. With 2 * mic = near + r
    and r as the true playback signal, the late residual is r - shift(r).
    Use signed 16-bit samples widened to Python integers before subtraction.
    """
    energy, error = 0, 0
    ratios = []
    for clip in samples:
        r = struct.unpack("<16000h", clip)
        late = (0,)*lag + r[:-lag]
        e = sum(a*a for a in r)
        require(e > 0)
        lost_tail = sum(a*a for a in r[-lag:])
        d = sum((a-b)**2 for a, b in zip(r, late))
        require(d == 2*e - lost_tail - 2*sum(a*b for a, b in zip(r, late)))
        energy += e
        error += d
        ratios.append(d/e)
    return {"lag_samples": lag, "n": len(ratios), "playback_sum_squares": energy,
            "late_error_sum_squares": error, "gain_error_fraction": [1, 25],
            "median_late_ratio": round(median(ratios), 8),
            "late_above_no_reference": sum(v > 1 for v in ratios)}


def roles(rows, repeated, pcm):
    # Rebuild the test pairs from metadata, then count the ordered labels.
    bins = [[i for i, row in enumerate(rows) if row[1] == label] for label in range(8)]
    rng = random.Random(907)
    for bucket in bins:
        rng.shuffle(bucket)
    distinct = [(a, b) for a in range(8) for b in range(a + 1, 8)]
    ordered, uses = [], Counter()
    for _ in range(min(map(len, bins)) // 16):
        for a, b in distinct * 2 + [(i, i) for i in range(8)]:
            left = bins[a].pop()
            right = next(i for i in reversed(bins[b]) if rows[i][0] != rows[left][0])
            bins[b].remove(right)
            uses.update((left, right))
            ordered.extend([(left, right), (right, left)])
    require(len(uses) == len(ordered) == 896 and max(uses.values()) == 1)
    require(all(rows[x][0] != rows[y][0] for x, y in ordered))
    cells = [[0] * 8 for _ in WORDS]
    for x, y in ordered:
        cells[rows[x][1]][rows[y][1]] += 1
    require(all(n == 14 for row in cells for n in row))
    diff = sum(rows[x][1] != rows[y][1] for x, y in ordered)
    same = len(ordered) - diff
    # With equal microphone samples, one prediction must serve both orientations.
    # With only a playback label, each column gets one predicted user label.
    columns = list(zip(*cells))
    paired = [(repeated.get(x, x), repeated.get(y, y)) for x, y in ordered]
    return {
        "different_word_residual": residual(pcm[y] for x, y in ordered if rows[x][1] != rows[y][1]),
        "distinct_pcm_pairs": len(set(paired)),
        "unique_selected_pcm": len({x for x, _ in paired}),
        "cells_user_by_playback": cells,
        "distinct_clips": len(uses),
        "distinct_speaker_ids": len({rows[x][0] for x in uses}),
        "max_pairs_per_speaker_id": max(Counter(rows[x][0] for x in uses).values()),
        "orientations": len(ordered),
        "orientations_different": diff,
        "orientations_same": same,
        "microphone_only_upper_bound": same + diff // 2,
        "playback_word_only_max": sum(max(column) for column in columns),
        "playback_word_only_max_different": sum(
            max(value for i, value in enumerate(col) if i != j)
            for j, col in enumerate(columns)
        ),
        "first_user": [WORDS[rows[x][1]] for x, _ in ordered[:2]],
        "first_playback": [WORDS[rows[y][1]] for _, y in ordered[:2]],
    }


def audit(archive):
    rows, samples, repetitions = load(archive)
    speakers = sorted({r[0] for r in rows})
    random.Random(2026).shuffle(speakers)
    split_id = {s: int(i >= len(speakers) * 70 // 100) + int(i >= len(speakers) * 85 // 100)
                for i, s in enumerate(speakers)}
    groups = [[row for row in rows if split_id[row[0]] == k] for k in range(3)]
    buckets = [set(r[0] for r in group) for group in groups]
    require(sum(map(len, buckets)) == len(speakers) == 1750)
    counts = [{"split": tag, "speakers": len(speakers_in_group), "clips": len(g),
               "classes": [sum(y == i for _, y in g) for i in range(8)]}
              for tag, g, speakers_in_group in zip(PARTS, groups, buckets)]
    repeated = sum(len({split_id[rows[i][0]] for i in ids}) > 1 for ids in repetitions)
    repeated_by_split = []
    for split, part in enumerate(PARTS):
        local = [[i for i in ids if split_id[rows[i][0]] == split] for ids in repetitions]
        repeats = [ids for ids in local if len(ids) > 1]
        repeated_by_split.append({"split": part, "groups": len(repeats),
                                  "extra_copies": sum(len(ids) - 1 for ids in repeats)})
    # A repeated identity names a waveform, even if two members have different names.
    ids_in_test = [i for i, (s, _) in enumerate(rows) if split_id[s] == 2]
    local = {i: k for k, i in enumerate(ids_in_test)}
    identity = {local[i]: local[ids[0]] for ids in repetitions if ids[0] in local
                for i in ids if i in local}
    return {"words": WORDS, "splits": counts, "repeated_pcm_groups": len(repetitions),
            "cross_split_repeated_pcm_groups": repeated, "within_split_pcm": repeated_by_split,
            "conflicting_label_groups": sum(len({rows[i][1] for i in ids}) > 1 for ids in repetitions),
            "multiple_speaker_id_groups": sum(len({rows[i][0] for i in ids}) > 1 for ids in repetitions),
            "roles": roles(groups[2], identity, [samples[i] for i in ids_in_test])}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    print(json.dumps(audit(args.archive), indent=2))
