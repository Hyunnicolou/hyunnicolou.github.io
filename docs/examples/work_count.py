"""Count dense operations for two questions about one clip.

Use PyTorch 2.8 on CPU. Run beside duplex_lab.py with Python assertions enabled.
No speech archive, trained weights or service are needed for this shape check.

    python work_count.py > work.json
"""

from collections import Counter
import json

import torch
from torch import nn

from duplex_lab import SpeechAdapter, TextReader


@torch.inference_mode()
def run():
    if not __debug__:
        raise RuntimeError("Assertions must be enabled")
    torch.manual_seed(11)
    torch.set_num_threads(1)
    adapter, reader = SpeechAdapter().eval(), TextReader().eval()
    # The convolutional and recurrent widths do not depend on the input values.
    x = torch.randn(8, 48, 98)
    tasks = [torch.full((len(x),), i) for i in range(2)]
    work, visits = Counter(), Counter()

    def inspect(module, args, out):
        if isinstance(module, nn.Conv1d):
            part = "convolution"
            n = module.kernel_size[0] * (module.in_channels // module.groups)
        elif isinstance(module, nn.Linear):
            part = "projection" if module.out_features == 32 else "vocabulary"
            n = module.in_features
        elif isinstance(module, nn.GRUCell):
            # Count the full input and recurrent products, including a zero initial state.
            part = "recurrence"
            n = 3 * (module.input_size + module.hidden_size)
        else:
            raise TypeError(type(module))
        assert out.size(0) == len(x)
        work[part] += n * out[0].numel()
        visits[part] += 1

    hooks = [
        m.register_forward_hook(inspect)
        for model in (adapter, reader) for m in model.modules()
        if isinstance(m, (nn.Conv1d, nn.Linear, nn.GRUCell))
    ]

    def measure(mode):
        work.clear()
        visits.clear()
        if mode == "repeat":
            ys = [reader(adapter(x), t) for t in tasks]
        elif mode == "share_vector":
            z = adapter(x)
            ys = [reader(z, t) for t in tasks]
        elif mode == "share_prefix":
            h = reader.cell(adapter(x))
            ys = [reader.head(reader.cell(reader.tasks(t), h)) for t in tasks]
        else:
            raise ValueError(mode)
        return torch.stack(ys), {"dense_macs": sum(work.values()), "parts": dict(work),
                                 "calls": dict(visits)}

    rows = {}
    baseline, rows["repeat"] = measure("repeat")
    for mode in ("share_vector", "share_prefix"):
        logits, rows[mode] = measure(mode)
        assert torch.equal(logits, baseline)
    for h in hooks:
        h.remove()

    # Second count using the layer specification, without the hook outputs.
    conv = sum(t * a * b * 5 for t, a, b in
               ((98, 48, 80), (49, 80, 96), (25, 96, 112), (13, 112, 128)))
    project, cell, output = 128 * 32, 3 * 48 * (32 + 48), 48 * 8
    for k, multiplicity, steps in (("repeat", 2, 4), ("share_vector", 1, 4), ("share_prefix", 1, 3)):
        assert rows[k]["parts"] == {"convolution": conv*multiplicity,
                                     "projection": project*multiplicity,
                                     "recurrence": cell*steps, "vocabulary": output*2}
    return {
        "unit": "One 98-frame input and two instructions, one product-accumulation per dense coefficient.",
        "excludes": ["feature extraction", "pooling", "bias", "normalization", "activations",
                     "pointwise operations", "memory movement", "scheduling", "wall time"],
        "fixture": "Eight synthetic inputs with randomly initialized dense networks. No recognition claim.",
        "paths": rows,
        "exact_logit_agreement": True,
    }


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
