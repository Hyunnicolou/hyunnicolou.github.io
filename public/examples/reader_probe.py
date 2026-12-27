"""Test the frozen text reader directly. No audio or adapter is involved.

Run next to duplex_lab.py with PyTorch 2.8 and Python 3.10.
    python reader_probe.py > reader.json
"""

import json

import torch

from duplex_lab import SEEDS, WORDS, freeze_reader


def probe():
    torch.set_num_threads(3)
    torch.use_deterministic_algorithms(True)
    labels = torch.arange(len(WORDS))
    results = []
    for seed in SEEDS:
        reader = freeze_reader(seed)
        original = reader.words(labels)
        rolled = original.roll(shifts=7, dims=-1)
        row = {"seed": seed}
        for k, vectors in (("original", original), ("rolled", rolled)):
            record = {}
            for task, name in enumerate(["copy", "opposite"]):
                predicted = reader(vectors, torch.full_like(labels, task)).argmax(1)
                count = int(predicted.eq(labels ^ task).sum())
                if k == "original" and count != len(labels):
                    raise ArithmeticError("The text baseline failed")
                record[name] = {"correct": count, "predictions": predicted.tolist()}
            row[k] = record
        results.append(row)
    return {"experiment": "read-the-targets-directly", "words": list(WORDS), "shift": 7,
            "pytorch": str(torch.__version__), "runs": results}


if __name__ == "__main__":
    print(json.dumps(probe(), indent=2))
