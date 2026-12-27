"""Supplemental eight-class batch check for duplex_lab.py. No network access.

Place both scripts in the same folder, then run with ordinary Python (no -O).
    python batch_audit.py mini_speech_commands.zip --output batch-audit.json
"""

import argparse
import json
from pathlib import Path

import torch
from duplex_lab import WORDS, correct, features, freeze_reader, parity, predict, read_corpus, train


def run(archive):
    if not __debug__:
        raise RuntimeError("Assertions must be enabled")
    # This supplemental fit has a separate CPU thread setting. Keep it out of
    # the original three-seed estimates and do not choose a seed on test scores.
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    audio, labels, split, _, _ = read_corpus(archive)
    train_rows, valid_rows, test_rows = (split == 0), (split == 1), (split == 2)
    x = features(audio)
    mu = x[train_rows].mean((0, 2), keepdim=True)
    sigma = x[train_rows].std((0, 2), keepdim=True).clamp_min(1e-6)
    x = (x - mu) / sigma
    seed = 11
    weight = 1.0
    reader = freeze_reader(seed)
    adapter, fit = train(reader, seed, weight, x[train_rows], labels[train_rows],
                         x[valid_rows], labels[valid_rows])
    tx = x[test_rows]
    ty = labels[test_rows]
    ids = torch.stack([(ty == i).nonzero().flatten()[:4] for i in range(len(WORDS))])
    ids = ids.T.reshape(-1)
    selected = tx[ids]
    assert ty[ids].bincount().tolist() == [4] * len(WORDS)
    assert len(ids.unique()) == len(ids) == 32
    assert ty[:32].unique().tolist() == [0]
    agreement = parity(adapter, reader, selected)
    forward = predict(adapter, reader, selected)
    backwards = predict(adapter, reader, selected.flip(0)).flip(0)
    assert torch.equal(forward, backwards)
    return {"experiment": "balanced-batch-diagnostic", "pytorch": str(torch.__version__),
            "threads": torch.get_num_threads(), "seed": seed, "anchor_weight": weight,
            "validation_selected_epoch": fit["epoch"],
            "clips_per_word": dict(zip(WORDS, ty[ids].bincount().tolist())),
            "agreement": agreement,
            "order_agreement": int((forward == backwards).sum()),
            "label_correct": correct(forward, ty[ids]),
            "purpose": "Implementation agreement on a separate fit. Top-1 agreement is not accuracy."}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--output", type=Path, default=Path("batch-audit.json"))
    args = parser.parse_args()
    result = run(args.archive)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
