"""Replay the public measurements from a local checkout. No outbound requests.

Recommended environment: Python 3.12 and NumPy 2.2.6. This runs the checked-in
programs. Give it only the original archives. Omit an archive to skip that
group. The PyTorch training runs have their own environments and instructions.

    python -B public/examples/reproduce.py
    python -B public/examples/reproduce.py --speech mini_speech_commands.zip --digits fsdd-1.0.10.zip --air AIR_wav_files.zip
"""

import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
TABLES = HERE.parent / "experiments"


def equal(actual, expected, path="result"):
    """Exact fields, types and counts. Allow a numerical tolerance for peak logit errors only."""
    if type(actual) is not type(expected):
        raise ValueError("Type at " + path)
    if isinstance(actual, dict):
        if actual.keys() != expected.keys():
            raise ValueError("Fields at " + path)
        for k, value in actual.items():
            equal(value, expected[k], path + "." + k)
    elif isinstance(actual, list):
        if len(actual) != len(expected):
            raise ValueError("Length at " + path)
        for i, (a, b) in enumerate(zip(actual, expected)):
            equal(a, b, f"{path}[{i}]")
    elif type(actual) is float and path.endswith(".max_abs_error"):
        if not math.isfinite(actual) or not math.isclose(actual, expected, rel_tol=0, abs_tol=1e-10):
            raise ValueError("Maximum error at " + path)
    elif actual != expected or (type(actual) is float and not math.isfinite(actual)):
        raise ValueError("Value at " + path)


def unique(items):
    result = dict(items)
    if len(items) != len(result):
        raise ValueError("Duplicate JSON field")
    return result


def load(study, key="results"):
    return json.loads((TABLES / study / (key + ".json")).read_text(encoding="utf-8"), object_pairs_hook=unique)


def execute(name, *args):
    program = HERE / (name + ".py")
    if not program.is_file() or program.is_symlink() or program.resolve().parent != HERE:
        raise ValueError("Missing public program")
    print("Running", name, flush=True)
    env = dict(os.environ, OPENBLAS_NUM_THREADS="1", VECLIB_MAXIMUM_THREADS="1",
               MKL_NUM_THREADS="1", OMP_NUM_THREADS="1")
    proc = subprocess.run([sys.executable, "-B", program, *args], cwd=HERE, env=env,
                          check=True, stdout=subprocess.PIPE)
    return json.loads(proc.stdout, object_pairs_hook=unique)


def replay(speech=None, digits=None, air=None):
    completed = []

    def compare(study, run):
        equal(run, load(study), study)
        print("Matched", study, flush=True)
        completed.append(study)

    study = "prefix-identity-v1"
    seed = str(load(study, "plan")["seed"])
    seq = execute("prefix_identity", "--seed", seed, "--method", "sequence")
    stepped_outputs = execute("prefix_identity", "--seed", seed, "--method", "token")
    equal(seq, stepped_outputs)
    compare(study, seq)

    study = "feedback-transfer-v2"
    if (TABLES / study).is_dir():
        policy = TABLES / study / "proposals.json"
        events = execute("feedback_transfer", policy, "--method", "event")
        ticks = execute("feedback_transfer", policy, "--method", "reference")
        equal(events, ticks)
        compare(study, events)

    if digits:
        study = "overlap-placement-v1"
        compare(study, execute("overlap_placement", digits.resolve(), TABLES / study / "plan.json"))
    else:
        print("Skipped isolated digits. Use --digits with the tagged archive.")

    if speech:
        source = speech.resolve()
        design = execute("split_audit", source)
        equal(design, load("full-duplex-speech", "splits"))
        equal(design["splits"], load("full-duplex-speech")["splits"])
        print("Matched full-duplex sample selection and duplicate counts. Training is separate.", flush=True)
        direct = execute("reference_delay", source, "--method", "waveform")
        equal(direct, execute("reference_delay", source))
        compare("reference-delay-v1", direct)
        fit = execute("delay_recovery", source)
        equal(fit, execute("delay_recovery", source, "--method", "direct"))
        compare("delay-recovery-v1", fit)
        study = "refresh-policy-v1"
        plan = load(study, "plan")
        args = (source, "--params", json.dumps(plan["chosen_params"]))
        policy = execute("refresh_policy", *args)
        equal(policy, execute("refresh_policy", *args, "--method", "direct"))
        shift = execute("refresh_scale", *args)
        equal(shift, execute("refresh_scale", *args, "--method", "direct"))
        policy.update(stress_test=shift, predicted_sign=plan["predicted_sign"],
                      discordant_replay=execute("trace_policy", *args))
        compare(study, policy)
    else:
        print("Skipped the three delay studies. Use --speech with the original archive.")
    if (TABLES / "room-memory-v1").is_dir():
        if speech and air:
            study = "room-memory-v1"
            compare(study, execute("room_memory", speech.resolve(), air.resolve(), TABLES / study / "plan.json"))
        else:
            print("Skipped the room study. Use both --air and --speech.")
    for path in sorted(TABLES.glob("retrieval-panel-*/results.json")):
        study = path.parent.name
        script = load(study, "plan")["script"]
        if script != "paper_retrieval_" + study.rsplit("-",1)[1] + ".py":
            raise ValueError("Unexpected panel script")
        result = execute(script[:-3], path.resolve())
        if result.get("groups")!=9 or result.get("cohorts")!=3:
            raise ValueError("Incomplete metadata panel")
        print("Replayed within-group ranks", study, flush=True)
        completed.append(study)
    return completed


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--speech", type=Path)
    parser.add_argument("--digits", type=Path)
    parser.add_argument("--air", type=Path, help="Inner AIR v1.4 WAV archive")
    options = parser.parse_args()
    if options.air and not options.speech:
        parser.error("--air requires --speech")
    done = replay(options.speech, options.digits, options.air)
    print("Study tables reproduced:", len(done))
