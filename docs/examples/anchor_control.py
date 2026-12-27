"""Additional target-frame control for duplex_lab.py.

Use this script with the original training program and unmodified mini Speech
Commands archive. The coordinate roll was chosen before seeing test results.
It is the only target transform tested. This uses the same data as the original
fits. It is an ablation, not a new test set.

    python anchor_control.py mini_speech_commands.zip
"""
import argparse
import json
from pathlib import Path

import torch

from duplex_lab import (SEEDS, WORDS, correct, features, freeze_reader, predict,
                        read_corpus, train)


class RolledTargets(torch.nn.Module):
    """Change only the vector used on the right side of the anchor loss."""

    def __init__(self, reader):
        super().__init__()
        self.reader = reader

    def words(self, y):
        return self.reader.words(y).roll(shifts=7, dims=-1)

    def forward(self, vector, task):
        return self.reader(vector, task)


def check(reader, control):
    y = torch.arange(len(WORDS))
    w = reader.words(y)
    rolled = control.words(y)
    assert w.shape == (len(WORDS), 32)
    assert torch.equal(w, rolled.roll(-7, dims=1))
    assert (w != rolled).any(dim=-1).all()
    # Permuting columns preserves the full Gram matrix in exact arithmetic.
    a, b = w.double(), rolled.double()
    err = float((a @ a.T - b @ b.T).abs().max())
    assert err < 1e-10
    for task in (torch.zeros_like(y), torch.ones_like(y)):
        assert torch.equal(control(w, task), reader(w, task))
        assert torch.equal(control(w, task).argmax(1), y ^ task)
    return err


def run(archive):
    if not __debug__:
        raise RuntimeError("Assertions must be enabled")
    torch.set_num_threads(3)
    torch.use_deterministic_algorithms(True)
    audio, labels, split, _, counts = read_corpus(archive)
    x = features(audio)
    del audio
    tr, va, te = [split == i for i in range(3)]
    mean = x[tr].mean((0, 2), keepdim=True)
    sd = x[tr].std((0, 2), keepdim=True).clamp_min(1e-6)
    x = (x - mean) / sd
    fits = []
    data = (x[tr], labels[tr], x[va], labels[va])
    for seed in SEEDS:
        reader = freeze_reader(seed)
        control = RolledTargets(reader).eval()
        error = check(reader, control)
        adapter, stats = train(control, seed, 1.0, *data)
        stats["max_abs_gram_error"] = error
        assert check(reader, control) == error
        fits.append((adapter, reader, stats))
    for adapter, reader, stats in fits:
        # Evaluate using the original reader and unmodified task input.
        stats["clean"] = correct(predict(adapter, reader, x[te]), labels[te])
    return {"experiment": "duplex-lab-rolled-targets", "shift": 7,
            "splits": counts, "pytorch": str(torch.__version__),
            "threads": torch.get_num_threads(), "runs": [s for _, _, s in fits]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--output", type=Path, default=Path("anchor-control.json"))
    args = parser.parse_args()
    result = run(args.archive)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
