"""Two counterfactuals for a speech interface. Run on CPU with Python 3.10+.

    python duplex_lab.py mini_speech_commands.zip --output results.json

Dataset: Pete Warden, Speech Commands (CC BY 4.0), TensorFlow mini subset.
https://www.tensorflow.org/tutorials/audio/simple_audio
https://storage.googleapis.com/download.tensorflow.org/data/mini_speech_commands.zip
https://arxiv.org/abs/1804.03209

No network access or audio extraction. The report contains aggregate counts and
the words in a fixed illustrative pair. All model weights stay in memory.
"""

import argparse
import copy
import io
import itertools
import json
import platform
import random
import wave
import zipfile
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F


WORDS = ("down", "up", "left", "right", "no", "yes", "stop", "go")
SEEDS = (11, 29, 47)
EPOCHS = 18
BATCH = 96
N = len(WORDS)
RATE = 16000
SPLIT_SEED = 2026


def read_corpus(archive):
    """The prefix before _nohash_ is a speaker proxy. Keep each prefix together."""
    with zipfile.ZipFile(archive) as z:
        files = sorted(p for p in z.namelist() if p.startswith("mini_speech_commands/")
                       and p.endswith(".wav") and Path(p).parent.name in WORDS)
        assert len(files) == 8000
        speakers = [Path(p).stem.split("_nohash_")[0] for p in files]
        unique = sorted(set(speakers))
        random.Random(SPLIT_SEED).shuffle(unique)
        k, j = len(unique) * 70 // 100, len(unique) * 85 // 100
        pools = [set(unique[:k]), set(unique[k:j]), set(unique[j:])]
        assert sum(map(len, pools)) == len(set.union(*pools))
        selection = {s: i for i, pool in enumerate(pools) for s in pool}
        split = torch.tensor([selection[s] for s in speakers])
        labels = torch.tensor([WORDS.index(Path(p).parent.name) for p in files])
        audio = torch.zeros((len(files), RATE))
        for i, name in enumerate(files):
            with wave.open(io.BytesIO(z.read(name)), "rb") as f:
                assert (f.getframerate(), f.getnchannels(), f.getsampwidth()) == (RATE, 1, 2)
                assert 0 < f.getnframes() <= RATE
                pcm = np.frombuffer(f.readframes(RATE), dtype="<i2").astype(np.float32)
                audio[i, :len(pcm)] = torch.from_numpy(pcm) / 32768.0
    counts = [{"split": label, "speakers": len(pool), "clips": int((split == i).sum()),
               "classes": labels[split == i].bincount(minlength=N).tolist()}
              for i, (pool, label) in enumerate(zip(pools, ("train", "validation", "test")))]
    return audio, labels, split, speakers, counts


def features(x):
    """Log energies in 48 triangular mel bands, with no centered padding."""
    freq = torch.arange(201) * (RATE / 400)
    mels = torch.linspace(0, 2595 * np.log10(1 + 8000 / 700), 50)
    hz = 700 * (10 ** (mels / 2595) - 1)
    rising = (freq - hz[:-2, None]) / (hz[1:-1] - hz[:-2])[:, None]
    falling = (hz[2:, None] - freq) / (hz[2:] - hz[1:-1])[:, None]
    bank = torch.minimum(rising, falling).clamp_min(0)
    window = torch.hann_window(400)
    result = []
    for block in x.split(128):
        spectrum = torch.stft(block, 400, 160, window=window, center=False, return_complex=True)
        result.append(torch.log((bank @ spectrum.abs().square()).clamp_min(1e-7)))
    return torch.cat(result)


class TextReader(nn.Module):
    """A word vector followed by one instruction, read as two recurrent steps."""

    def __init__(self):
        super().__init__()
        self.words = nn.Embedding(N, 32)
        self.tasks = nn.Embedding(2, 32)
        self.cell = nn.GRUCell(32, 48)
        self.head = nn.Linear(48, N)

    def forward(self, vector, task):
        state = self.cell(vector)
        return self.head(self.cell(self.tasks(task), state))


def freeze_reader(seed):
    torch.manual_seed(seed)
    reader = TextReader()
    opt = torch.optim.AdamW(reader.parameters(), lr=0.01, weight_decay=0.01)
    y = torch.arange(N).repeat(2)
    task = torch.arange(2).repeat_interleave(N)
    target = y ^ task  # Adjacent entries in WORDS are semantic opposites.
    for _ in range(300):
        opt.zero_grad(set_to_none=True)
        loss = F.cross_entropy(reader(reader.words(y), task), target)
        loss.backward()
        opt.step()
    reader.eval().requires_grad_(False)
    assert torch.equal(reader(reader.words(y), task).argmax(1), target)
    return reader


class SpeechAdapter(nn.Module):
    """One second of speech in, one continuous word slot out."""

    def __init__(self):
        super().__init__()
        layers = []
        for a, b, width, stride in ((48, 80, 5, 1), (80, 96, 5, 2),
                                     (96, 112, 5, 2), (112, 128, 5, 2)):
            layers.extend([nn.Conv1d(a, b, width, stride, padding=width // 2, bias=False),
                           nn.BatchNorm1d(b), nn.SiLU()])
        self.net = nn.Sequential(*layers)
        self.project = nn.Sequential(nn.Dropout(p=0.15), nn.Linear(128, 32))

    def forward(self, x):
        h = self.net(x)
        return self.project(h.mean(2))


@torch.inference_mode()
def predict(adapter, reader, x):
    vectors = torch.cat([adapter(v) for v in x.split(128)])
    outputs = torch.stack([reader(vectors, torch.full((len(x),), t)) for t in range(2)], dim=1)
    return outputs.argmax(2)


def correct(pred, y):
    return {"copy": int((pred[:, 0] == y).sum()),
            "opposite": int((pred[:, 1] == (y ^ 1)).sum()),
            "both": int(((pred[:, 0] == y) & (pred[:, 1] == (y ^ 1))).sum())}


def train(reader, seed, weight, train_x, train_y, val_x, val_y):
    torch.manual_seed(1000 + seed)
    adapter = SpeechAdapter()
    opt = torch.optim.AdamW(adapter.parameters(), lr=0.003, weight_decay=0.01)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=EPOCHS, eta_min=0.0001)
    history = []
    best, best_epoch, checkpoint = -1, None, None
    for epoch in range(1, EPOCHS + 1):
        adapter.train()
        total = 0.0
        for idx in torch.randperm(len(train_x)).split(BATCH):
            x, y = train_x[idx], train_y[idx]
            z = adapter(x)
            logits = reader(z, torch.zeros_like(y))
            loss = F.cross_entropy(logits, y) + weight * F.mse_loss(z, reader.words(y))
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            total += float(loss.detach()) * len(y)
        schedule.step()
        adapter.eval()
        # Only the copy task can affect checkpoint selection.
        with torch.inference_mode():
            z_val = torch.cat([adapter(v) for v in val_x.split(128)])
            answer = reader(z_val, torch.zeros_like(val_y)).argmax(1)
            score = int((answer == val_y).sum())
        history.append({"epoch": epoch, "objective": round(total / len(train_x), 6),
                        "validation_copy_correct": score})
        if score > best:
            best, best_epoch = score, epoch
            checkpoint = copy.deepcopy(adapter.state_dict())
        print(f"seed={seed} anchor={weight} epoch={epoch} valid={score}/{len(val_y)}", flush=True)
    adapter.load_state_dict(checkpoint)
    return adapter.eval(), {"seed": seed, "anchor_weight": weight, "epoch": best_epoch,
                            "validation_copy_correct": best, "curve": history}


def make_pairs(labels, speakers):
    """Use every selected recording in one unordered pair. Balance all 64 role cells."""
    rng = random.Random(907)
    bins = [(labels == i).nonzero().flatten().tolist() for i in range(N)]
    for items in bins:
        rng.shuffle(items)
    blocks = min(map(len, bins)) // (2 * N)
    assert blocks > 0
    pairs = []
    for _ in range(blocks):
        for i, j in list(itertools.combinations(range(N), 2)) * 2 + [(i, i) for i in range(N)]:
            a = bins[i].pop()
            options = bins[j]
            b_idx = next(k for k in range(len(options) - 1, -1, -1)
                         if speakers[options[k]] != speakers[a])
            b = options.pop(b_idx)
            pairs.append((a, b))
    a, b = torch.tensor(pairs).T
    assert len(set(a.tolist() + b.tolist())) == 2 * len(pairs)
    u, r = torch.stack((a, b), dim=1).flatten(), torch.stack((b, a), dim=1).flatten()
    assert torch.all(torch.bincount(labels[u] * N + labels[r], minlength=N*N) == 2 * blocks)
    return u, r


def build_conditions(audio, labels, speakers, normalize):
    u, r = make_pairs(labels, speakers)
    near, reference = audio[u], audio[r]
    mic = (near + reference) / 2
    assert torch.equal(mic[::2], mic[1::2])
    assert torch.equal(2 * mic - reference, near)
    delayed = F.pad(reference[:, :-160], (160, 0))
    variants = {"microphone": 2 * mic, "exact": 2 * mic - reference,
                "gain_0.8": 2 * mic - 0.8 * reference, "late_10ms": 2 * mic - delayed}
    return {k: normalize(features(v)) for k, v in variants.items()}, labels[u], labels[r]


def role_report(pred, y, r):
    same = (y == r)[::2]
    result = {}
    for name, mask in (("different", ~same), ("same", same)):
        p = pred.reshape(-1, 2)[mask]
        target = y.reshape(-1, 2)[mask]
        ok = p == target
        result[name] = {"pairs": len(p), "correct": int(ok.sum()),
                        "both": int(ok.all(1).sum()), "changed": int((p[:, 0] != p[:, 1]).sum())}
    result["example"] = [WORDS[i] for i in pred[:2].tolist()]
    return result


@torch.inference_mode()
def parity(adapter, reader, x):
    """Two prompts over a fixed clip. Check recomputation, reuse and singleton batches."""
    sample = x[:32]
    z = adapter(sample)
    tasks = [torch.full((len(sample),), i) for i in range(2)]
    once = torch.stack([reader(z, t) for t in tasks])
    twice = torch.stack([reader(adapter(sample), t) for t in tasks])
    single = torch.stack([torch.cat([reader(adapter(v), task[i:i+1])
                                     for i, v in enumerate(sample.split(1))]) for task in tasks])
    assert torch.equal(once.argmax(2), twice.argmax(2))
    assert torch.equal(once.argmax(2), single.argmax(2))
    return {"clips": len(sample), "prompts": 2,
            "reuse_max_abs_logit_delta": float((once - twice).abs().max()),
            "batch_max_abs_logit_delta": float((once - single).abs().max()),
            "reused_correct_vs_recomputed": int((once.argmax(2) == twice.argmax(2)).sum()),
            "batch_correct_vs_single": int((once.argmax(2) == single.argmax(2)).sum())}


def run(archive):
    torch.set_num_threads(3)
    torch.use_deterministic_algorithms(True)
    audio, labels, split, speakers, counts = read_corpus(archive)
    print(counts, flush=True)
    x = features(audio)
    tr, va, te = [split == i for i in range(3)]
    mean = x[tr].mean((0, 2), keepdim=True)
    sd = x[tr].std((0, 2), keepdim=True).clamp_min(1e-6)

    def normalize(v):
        return (v - mean) / sd

    x = normalize(x)
    models = []
    train_data = (x[tr], labels[tr], x[va], labels[va])
    for seed in SEEDS:
        reader = freeze_reader(seed)
        for weight in (0.0, 1.0):
            adapter, record = train(reader, seed, weight, *train_data)
            models.append((adapter, reader, record))

    conditions, y, r = build_conditions(audio[te], labels[te],
                                        [s for s, keep in zip(speakers, te) if bool(keep)], normalize)
    for adapter, reader, record in models:
        record["clean"] = correct(predict(adapter, reader, x[te]), labels[te])
        record["parity"] = parity(adapter, reader, x[te])
        record["roles"] = {}
        if record["anchor_weight"] == 1.0:
            for name, inputs in conditions.items():
                pred = predict(adapter, reader, inputs)[:, 0]
                data = role_report(pred, y, r)
                if name == "microphone":
                    assert data["different"]["both"] == 0
                    assert data["different"]["changed"] == 0
                record["roles"][name] = data
        print(record["seed"], record["anchor_weight"], record["clean"], flush=True)

    return {"experiment": "duplex-lab-v1", "python": platform.python_version(),
            "pytorch": str(torch.__version__), "numpy": str(np.__version__), "device": "cpu",
            "words": WORDS, "splits": counts, "split_seed": SPLIT_SEED,
            "text_pairs_correct": 2*N, "epochs": EPOCHS, "batch_size": BATCH,
            "example_user": [WORDS[i] for i in y[:2].tolist()],
            "example_reference": [WORDS[i] for i in r[:2].tolist()],
            "runs": [data for _, _, data in models]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--output", type=Path, default=Path("results.json"))
    args = parser.parse_args()
    result = run(args.archive)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
