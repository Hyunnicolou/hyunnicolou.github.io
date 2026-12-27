"""Replay the public measurements from a local checkout. No outbound requests.

Recommended environment: Python 3.12 and NumPy 2.2.6. This runs the checked-in
programs. Give it only the original archives. Omit an archive to skip that
group. The PyTorch training runs have their own environments and instructions.

    python -B public/examples/reproduce.py
    python -B public/examples/reproduce.py --matched-only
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


def matched(speech=None, test_commands=None, fits=None):
    """Score strings need only NumPy. Full CPU inference requires both archives and local refits."""
    study = "matched-residual-v1"
    path = TABLES / study / "results.json"
    if not path.is_file():
        raise ValueError("This edition has no matched residual results")
    if (test_commands or fits) and not (speech and test_commands and fits):
        raise ValueError("Supply --speech, --test-commands and --fits together")
    status = execute("paired_scores", path)
    equal(status, {"verified": True, "blocks": 35, "recording_pairs": 304})
    print("Matched all paired scores and intervals from the saved word decisions.", flush=True)
    if test_commands:
        actual = execute("matched_speech", speech.resolve(), test_commands.resolve(),
                         fits.resolve(), TABLES / "full-duplex-speech" / "results.json")
        equal(actual, load(study), study)
        print("Matched fresh CPU predictions and signal audits from saved refits.", flush=True)
    else:
        print("Skipped inference. Use --speech, --test-commands and --fits for a fresh pass.")
    return study


def replay(speech=None, digits=None, air=None, test_commands=None, fits=None, matched_only=False):
    completed = []
    if matched_only or test_commands or fits or (TABLES / "matched-residual-v1").is_dir():
        completed.append(matched(speech, test_commands, fits))
    if matched_only:
        return completed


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
    parser.add_argument("--test-commands", type=Path, help="Official Speech Commands test archive v0.02")
    parser.add_argument("--fits", type=Path, help="Local folder written by refit_speech.py")
    parser.add_argument("--matched-only", action="store_true", help="Only verify the equal-energy comparison")
    options = parser.parse_args()
    if (options.test_commands or options.fits) and not (options.speech and options.test_commands and options.fits):
        parser.error("--speech, --test-commands and --fits must be supplied together for inference")
    if options.matched_only and (options.digits or options.air or (options.speech and not options.fits)):
        parser.error("--matched-only accepts either no archives or the matched inference inputs")
    if options.air and not options.speech:
        parser.error("--air requires --speech")
    done = replay(options.speech, options.digits, options.air, options.test_commands, options.fits,
                  options.matched_only)
    print("Study tables reproduced:", len(done))
