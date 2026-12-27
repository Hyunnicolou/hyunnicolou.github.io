"""Test variable-length speech slots with a tiny, randomly initialized decoder.

Run with Python 3.10+ and PyTorch 2.8 on CPU. No downloads or audio required.
The numbers measure implementation agreement, never recognition quality.
"""

import json
import math
import torch
from torch.nn import functional as F


WIDTH, VOCAB = 12, 17
LENGTHS = (3, 1)


def model():
    rng = torch.Generator().manual_seed(901)
    def matrix(n, m, scale=1.0):
        return torch.randn(n, m, generator=rng, dtype=torch.float64) * scale

    words = matrix(VOCAB, WIDTH)
    position = matrix(32, WIDTH)
    q, k, v, head = [matrix(WIDTH, d, 1 / math.sqrt(WIDTH))
                     for d in (WIDTH, WIDTH, WIDTH, VOCAB)]
    speech = [matrix(n, WIDTH).requires_grad_() for n in LENGTHS]

    def pack(rows, answers=0):
        """Insert the projected speech rows, then pad on the left."""
        seqs, labels = [], []
        for i in rows:
            targets = [5 + i, 12 + i][:answers]
            seqs.append(torch.cat([words[[1]], speech[i], words[[2] + targets]]))
            labels.append(torch.tensor([-100] * (2 + LENGTHS[i]) + targets))
        length = max(map(len, seqs))
        pad = [length - len(s) for s in seqs]
        x = torch.stack([F.pad(s, (0, 0, n, 0)) for s, n in zip(seqs, pad)])
        alive = torch.arange(length)[None, :] >= torch.tensor(pad)[:, None]
        y = torch.stack([F.pad(s, (n, 0), value=-100) for s, n in zip(labels, pad)])
        return x, alive, y

    def step(x, visible, pos, cache=None):
        """One causal attention layer. Pad queries have no downstream consumers."""
        h = x + position[pos]
        keys, values = h @ k, h @ v
        if cache is not None:
            keys = torch.cat([cache[0], keys], dim=1)
            values = torch.cat([cache[1], values], dim=1)
        assert keys.shape[:2] == visible.shape
        length = keys.size(1)
        query_indices = torch.arange(length - x.size(1), length)
        causal = torch.arange(length)[None, :] <= query_indices[:, None]
        mask = visible[:, None, :] & causal
        scores = (h @ q) @ keys.transpose(1, 2) / math.sqrt(WIDTH)
        # An entirely masked pad query gets a zero attention vector.
        weights = scores.masked_fill(~mask, torch.finfo(scores.dtype).min).softmax(-1)
        weights = weights.masked_fill(~mask, 0)
        return (h + weights @ values) @ head, (keys, values)

    return pack, step, words, speech


def positions(valid):
    return (valid.long().cumsum(1) - 1).clamp_min(0)


def check():
    pack, step, words, speech = model()
    rows = [0, 1]
    x, valid, labels = pack(rows, answers=2)
    assert labels.tolist() == [[-100] * 5 + [5, 12], [-100] * 5 + [6, 13]]
    logits, _ = step(x, valid, positions(valid))
    # The logit at the answer marker predicts the first answer token.
    loss = F.cross_entropy(logits[:, :-1].reshape(-1, VOCAB), labels[:, 1:].reshape(-1))
    reference = F.cross_entropy(logits[:, -3:-1].reshape(-1, VOCAB), labels[:, -2:].reshape(-1))
    torch.testing.assert_close(loss, reference)
    grads = torch.autograd.grad(loss, speech)
    assert all((g.norm(dim=1) > 0).all() for g in grads)
    # A common error is using the loss mask to hide the speech prefix.
    wrong = valid.clone()
    for i, n in enumerate(LENGTHS):
        wrong[i, -3-n:-3] = False
    bad, _ = step(x, wrong, positions(valid))
    bad_loss = F.cross_entropy(bad[:, -3:-1].reshape(-1, VOCAB), labels[:, -2:].reshape(-1))
    assert all(g.abs().max() == 0 for g in torch.autograd.grad(bad_loss, speech))

    @torch.no_grad()
    def gold(n):
        out = []
        for row in rows:
            inputs, mask, _ = pack([row], answers=n)
            # No padding, no incremental state and no shared position helper.
            idx = torch.arange(inputs.size(1))[None, :]
            out.append(step(inputs, mask, idx)[0][0, -1])
        return torch.stack(out)

    first, second = gold(0), gold(1)
    # Force the same first answer for every path to isolate drift.
    a, mask, _ = pack(rows)
    report = {}
    for test in ("correct", "physical_index", "count_marker_once", "attend_to_padding"):
        pos = positions(mask)
        seen = mask.clone()
        if test == "physical_index":
            pos = torch.arange(mask.size(1))[None, :].expand_as(pos)
        if test == "attend_to_padding":
            seen[:] = True
        pre, cache = step(a, seen, pos)
        after = F.pad(seen, (0, 1), value=True)
        next_pos = pos[:, -1:] + 1
        if test == "count_marker_once":
            next_pos[:] = 3  # instruction, one placeholder and answer marker
        inc, _ = step(words[[5, 6]][:, None], after, next_pos, cache)
        delta = torch.stack([(pre[:, -1] - first).abs().amax(1),
                             (inc[:, -1] - second).abs().amax(1)]).detach()
        report[test] = {"prefill": delta[0].tolist(), "after_one_token": delta[1].tolist()}
        mismatch = delta > 1e-10
        expected = {
            "correct": [[False, False], [False, False]],
            "physical_index": [[False, True], [False, True]],
            "count_marker_once": [[False, False], [True, False]],
            "attend_to_padding": [[False, True], [False, True]],
        }
        assert mismatch.tolist() == expected[test], test
    return {"projected_lengths": list(LENGTHS), "supervised_targets": int((labels != -100).sum()),
            "speech_rows_with_gradient": sum(int((g.norm(dim=1) > 0).sum()) for g in grads),
            "speech_rows_if_hidden": 0, "max_abs_logit_errors": report}


if __name__ == "__main__":
    torch.set_num_threads(1)
    print(json.dumps(check(), indent=2))
