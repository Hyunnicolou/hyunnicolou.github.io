"""Derive the 20 ms RMS traces in the first role swap, without publishing any audio.

Run with NumPy and the same public archive as duplex_lab.py.
    python envelopes.py mini_speech_commands.zip > envelopes.json
Speech Commands by Pete Warden, CC BY 4.0 (TensorFlow mini subset).
https://www.tensorflow.org/tutorials/audio/simple_audio
"""

import argparse
import io
import json
from pathlib import Path
import random
import wave
from zipfile import ZipFile

import numpy as np


WORDS = ("down", "up", "left", "right", "no", "yes", "stop", "go")


def speaker(p):
    return Path(p).stem.split("_nohash_")[0]


def audio(archive, name):
    if archive.getinfo(name).file_size > 40000:
        raise ValueError("Invalid clip")
    with wave.open(io.BytesIO(archive.read(name)), "rb") as f:
        if (f.getnchannels(), f.getsampwidth(), f.getframerate()) != (1, 2, 16000):
            raise ValueError("Unexpected audio format")
        x = np.frombuffer(f.readframes(16000), dtype="<i2") / 32768
        return np.pad(x, (0, 16000 - len(x)))


def envelope(x):
    return np.sqrt(np.mean(x.reshape(50, 320) ** 2, axis=1))


def first_pair_names(archive):
    names = sorted(n for n in archive.namelist() if n.startswith("mini_speech_commands/")
                   and n.endswith(".wav") and Path(n).parent.name in WORDS)
    speakers = sorted(set(map(speaker, names)))
    if (len(names), len(speakers)) != (8000, 1750):
        raise ValueError("Expected the TensorFlow mini archive")
    random.Random(2026).shuffle(speakers)
    test = set(speakers[len(speakers)*85//100:])
    rng = random.Random(907)
    bins = [[n for n in names if Path(n).parent.name == w and speaker(n) in test] for w in WORDS]
    for bucket in bins:
        rng.shuffle(bucket)
    a = bins[0][-1]
    b = next(n for n in reversed(bins[1]) if speaker(n) != speaker(a))
    return a, b


def first_pair(archive):
    a, b = first_pair_names(archive)
    return audio(archive, a), audio(archive, b)


def generate(path):
    with ZipFile(path) as z:
        a, b = first_pair(z)
    mixture = a + b
    if not np.array_equal(mixture - a, b) or not np.array_equal(mixture - b, a):
        raise ArithmeticError("Exact subtraction check failed")
    output = {}
    for reference, word in ((b, "up"), (a, "down")):
        delayed = np.pad(reference[:-160], (160, 0))
        output[word] = {key: envelope(signal) for key, signal in {
            "microphone": mixture, "exact": mixture - reference,
            "gain_0.8": mixture - 0.8 * reference, "late_10ms": mixture - delayed,
        }.items()}
    scale = max(values.max() for variants in output.values() for values in variants.values())
    return {"bin_ms": 20, "units": "RMS divided by the maximum over all displayed conditions",
            "traces": {word: {key: (values / scale).round(5).tolist() for key, values in data.items()}
                       for word, data in output.items()}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    print(json.dumps(generate(parser.parse_args().archive), indent=2))
