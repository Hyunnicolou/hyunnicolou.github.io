"""Fixed isolated-digit probe. Python 3.12 and NumPy 2.2.6.

Read a local Free Spoken Digit Dataset v1.0.10 ZIP in memory. No network,
extraction, tuning, data split or experiment is performed by this module.
Data by the Free Spoken Digit Dataset contributors, CC BY-SA 4.0.
https://github.com/Jakobovski/free-spoken-digit-dataset/tree/v1.0.10
https://creativecommons.org/licenses/by-sa/4.0/
"""

from dataclasses import dataclass, field
import io
from pathlib import Path
import stat
import struct
from zipfile import BadZipFile, ZIP_DEFLATED, ZIP_STORED, ZipFile
import zlib

import numpy as np


SPEAKERS = ("george", "jackson", "lucas", "nicolas", "theo", "yweweler")
DIGITS = tuple(range(10))
RECORDINGS = tuple(range(50))
RATE = 8000
ROOT = "free-spoken-digit-dataset-1.0.10/"
RECORDING_DIR = ROOT + "recordings/"
MIN_FRAMES, MAX_FRAMES = 1148, 18262
MAX_ZIP_BYTES = 96 * 1024**2
MAX_TOTAL_BYTES = 192 * 1024**2
MAX_MEMBERS = 8192
MAX_WAV_BYTES = 128 * 1024
MAX_SIGNAL = 64000
FRAME, HOP, FFT = 200, 80, 256
MELS, BINS = 24, 4
LOW_HZ, HIGH_HZ = 80, 3800
LOG_FLOOR = 1e-12
FEATURE_DIM = (BINS + 2) * MELS
RIDGE = 1.0
STD_FLOOR = 1e-10
TIE_ATOL = 1e-10
PARITY_ATOL = PARITY_RTOL = 1e-9


def _expected():
    # Numeric ordering makes index 2 precede 10 regardless of ZIP member order.
    return {(speaker, digit, index): f"{RECORDING_DIR}{digit}_{speaker}_{index}.wav"
            for speaker in SPEAKERS for digit in DIGITS for index in RECORDINGS}


def _manifest(z):
    expected = _expected()
    names = set(expected.values())
    entries = z.infolist()
    if len(entries) > MAX_MEMBERS or sum(x.file_size for x in entries) > MAX_TOTAL_BYTES:
        raise ValueError("Archive exceeds the declared size limits")
    seen = set()
    for info in entries:
        name = info.filename
        parts = name.rstrip("/").split("/")
        mode = stat.S_IFMT(info.external_attr >> 16)
        if (not name.startswith(ROOT) or name in seen or info.orig_filename != name
                or "\\" in name or "//" in name or ":" in name
                or any(part in ("", ".", "..") for part in parts)
                or info.flag_bits & 0x41 or mode not in (0, stat.S_IFREG, stat.S_IFDIR)
                or info.compress_type not in (ZIP_STORED, ZIP_DEFLATED)):
            raise ValueError("Unexpected or duplicate archive entry")
        seen.add(name)
        if name == RECORDING_DIR:
            continue
        if name.startswith(RECORDING_DIR):
            if (name not in names or not 44 <= info.file_size <= MAX_WAV_BYTES
                    or info.compress_size <= 0 or mode == stat.S_IFDIR):
                raise ValueError("Unexpected recording metadata")
        elif name.lower().endswith(".wav"):
            raise ValueError("Unexpected audio outside the recordings folder")
    if not names.issubset(seen):
        raise ValueError("Incomplete recording set")
    return expected


def _decode(data):
    """Bounded little-endian RIFF parser. Skip inert metadata with word alignment."""
    if (not 44 <= len(data) <= MAX_WAV_BYTES or data[:4] != b"RIFF"
            or data[8:12] != b"WAVE" or struct.unpack_from("<I", data, 4)[0] != len(data) - 8):
        raise ValueError("Invalid RIFF container")
    pos, has_format, samples = 12, False, None
    while pos < len(data):
        if len(data) - pos < 8:
            raise ValueError("Truncated chunk header")
        tag, size = struct.unpack_from("<4sI", data, pos)
        pos += 8
        end = pos + size
        if end + (size & 1) > len(data):
            raise ValueError("Truncated chunk")
        if tag == b"fmt ":
            if has_format or size < 16:
                raise ValueError("Missing or duplicate format")
            kind, channels, rate, speed, block, bits = struct.unpack_from("<HHIIHH", data, pos)
            if kind == 65534:
                # WAVE_FORMAT_EXTENSIBLE with the PCM subformat and 16 valid bits.
                pcm_guid = bytes.fromhex("0100000000001000800000aa00389b71")
                if (size < 40 or struct.unpack_from("<HH", data, pos + 16) != (22, 16)
                        or data[pos + 24:pos + 40] != pcm_guid):
                    raise ValueError("Unsupported extended waveform format")
            elif kind != 1:
                raise ValueError("Expected uncompressed integer PCM")
            if (channels, rate, speed, block, bits) != (1, RATE, 2 * RATE, 2, 16):
                raise ValueError("Expected 8 kHz mono signed PCM16")
            has_format = True
        elif tag == b"data":
            if not has_format or samples is not None or size % 2 or not MIN_FRAMES <= size // 2 <= MAX_FRAMES:
                raise ValueError("Invalid recording data or length")
            samples = np.frombuffer(data, dtype="<i2", count=size // 2, offset=pos).astype(np.float64)
            samples /= 32768.0
        pos = end + (size & 1)
    if samples is None:
        raise ValueError("Missing audio data")
    return samples


def read_archive(path) -> dict:
    """Return numeric recording indices within sorted speaker and digit keys.

    Accept a local path or an in-memory BytesIO. Only the exact recording
    members are read. Repository scripts and other metadata are ignored.
    """
    source = path if isinstance(path, io.BytesIO) else Path(path)
    size = source.getbuffer().nbytes if isinstance(source, io.BytesIO) else source.stat().st_size
    if not 0 < size <= MAX_ZIP_BYTES:
        raise ValueError("Unexpected archive size")
    try:
        with ZipFile(source) as z:
            wanted = _manifest(z)
            result = {}
            for key, name in wanted.items():
                with z.open(name) as f:
                    data = f.read(MAX_WAV_BYTES + 1)
                if len(data) != z.getinfo(name).file_size:
                    raise ValueError("Unexpected recording size")
                result[key] = _decode(data)
            return result
    except (BadZipFile, EOFError, zlib.error, NotImplementedError) as exc:
        raise ValueError("Unreadable or damaged digit archive") from exc


def _mel_bank():
    lo, hi = 2595 * np.log10(1 + np.array([LOW_HZ, HIGH_HZ]) / 700)
    hz = 700 * (10 ** (np.linspace(lo, hi, MELS + 2) / 2595) - 1)
    bins = np.fft.rfftfreq(FFT, 1 / RATE)
    up = (bins - hz[:-2, None]) / (hz[1:-1] - hz[:-2])[:, None]
    down = (hz[2:, None] - bins) / (hz[2:] - hz[1:-1])[:, None]
    weights = np.maximum(0.0, np.minimum(up, down))
    return weights / weights.sum(axis=1, keepdims=True)


_WINDOW = np.hamming(FRAME)
_WINDOW_POWER = float(_WINDOW @ _WINDOW)
_BANK = _mel_bank()
_WINDOW.setflags(write=False)
_BANK.setflags(write=False)


def _real(values, ndim):
    a = np.asarray(values)
    if a.ndim != ndim or a.dtype.kind not in "iuf" or not a.size:
        raise ValueError("Expected a nonempty real array of the required rank")
    a = np.asarray(a, dtype=np.float64)
    if not np.isfinite(a).all():
        raise ValueError("Nonfinite input")
    return a


def features(signal) -> np.ndarray:
    """Four chronological log-mel means, pooled mean and population standard deviation."""
    x = _real(signal, 1)
    if len(x) > MAX_SIGNAL:
        raise ValueError("Expected at most eight seconds at 8 kHz")
    frames = 1 + (max(0, len(x) - FRAME) + HOP - 1) // HOP
    missing = FRAME + (frames - 1) * HOP - len(x)
    if missing:
        x = np.pad(x, (0, missing))
    framed = np.lib.stride_tricks.sliding_window_view(x, FRAME)[::HOP]
    with np.errstate(over="raise", invalid="raise", divide="raise"):
        spectrum = np.fft.rfft(framed * _WINDOW, n=FFT, axis=1)
        power = np.abs(spectrum) ** 2 / _WINDOW_POWER
        logged = np.log(np.maximum(power @ _BANK.T, LOG_FLOOR))
        temporal = []
        for i in range(BINS):
            begin = i * frames // BINS
            end = max(begin + 1, (i + 1) * frames // BINS)
            temporal.append(logged[begin:end].mean(axis=0))
        vector = np.concatenate([*temporal, logged.mean(axis=0), logged.std(axis=0)])
    if vector.shape != (FEATURE_DIM,) or not np.isfinite(vector).all():
        raise ArithmeticError("Feature computation failed")
    return vector


def _scores_array(values):
    a = _real(values, 2)
    if a.shape[1] != len(DIGITS):
        raise ValueError("Expected ten scores per row")
    return a


def _winners(scores):
    return scores >= scores.max(axis=1, keepdims=True) - TIE_ATOL


def predict_scores(scores) -> np.ndarray:
    """Use the smallest digit within the absolute numerical tie tolerance."""
    return _winners(_scores_array(scores)).argmax(axis=1)


@dataclass(frozen=True, slots=True)
class Predictor:
    method: str
    mean: np.ndarray = field(repr=False)
    scale: np.ndarray = field(repr=False)
    coefficients: np.ndarray = field(repr=False)

    def scores(self, X) -> np.ndarray:
        values = _real(X, 2)
        if values.shape[1] != len(self.mean):
            raise ValueError("Training and prediction feature dimensions differ")
        with np.errstate(over="raise", invalid="raise", divide="raise"):
            normalized = (values - self.mean) / self.scale
            output = normalized @ self.coefficients[:-1] + self.coefficients[-1]
        if not np.isfinite(output).all():
            raise ArithmeticError("Nonfinite class scores")
        return output

    def predict(self, X) -> np.ndarray:
        return predict_scores(self.scores(X))


def fit(X, y, method="normal") -> Predictor:
    """Fit one fixed ridge probe. The caller determines the training split."""
    if type(method) is not str or method not in ("normal", "reference"):
        raise ValueError("Unknown solver")
    train = _real(X, 2)
    labels = np.asarray(y)
    if (labels.shape != (len(train),) or labels.dtype.kind not in "iu"
            or not np.array_equal(np.unique(labels), DIGITS)
            or (isinstance(y, (tuple, list)) and any(isinstance(t, (bool, np.bool_)) for t in y))):
        raise ValueError("Expected a matching integer vector covering exactly digits 0 through 9")
    targets = np.eye(len(DIGITS))[labels.astype(np.int64)]
    n, d = train.shape
    with np.errstate(over="raise", invalid="raise", divide="raise"):
        mean = train.mean(axis=0)
        sd = train.std(axis=0)
        scale = np.where(sd <= STD_FLOOR, 1.0, sd)
        design = np.column_stack(((train - mean) / scale, np.ones(n)))
        if method == "normal":
            gram = design.T @ design
            gram[np.arange(d), np.arange(d)] += RIDGE
            coef = np.linalg.solve(gram, design.T @ targets)
        else:
            penalty = np.column_stack((np.sqrt(RIDGE) * np.eye(d), np.zeros(d)))
            augmented = np.vstack((design, penalty))
            padded = np.vstack((targets, np.zeros((d, len(DIGITS)))))
            coef, _, rank, _ = np.linalg.lstsq(augmented, padded, rcond=None)
            if rank != d + 1:
                raise ArithmeticError("Augmented design is rank deficient")
    for a in (mean, scale, coef):
        if not np.isfinite(a).all():
            raise ArithmeticError("Nonfinite fitted values")
        a.setflags(write=False)
    return Predictor(method, mean, scale, coef)


def check_parity(normal: Predictor, reference: Predictor, X) -> dict:
    """Fail if normalization, scores or decisions differ between the two fits."""
    if normal.method != "normal" or reference.method != "reference":
        raise ValueError("Supply the normal and reference fits in that order")
    if not (np.array_equal(normal.mean, reference.mean) and np.array_equal(normal.scale, reference.scale)):
        raise ArithmeticError("Training normalizers disagree")
    a, b = normal.scores(X), reference.scores(X)
    if not np.allclose(a, b, atol=PARITY_ATOL, rtol=PARITY_RTOL):
        raise ArithmeticError("Independent ridge score check failed")
    if not np.array_equal(predict_scores(a), predict_scores(b)):
        raise ArithmeticError("Independent ridge decision check failed")
    return {"n": len(a), "max_abs_delta": float(np.max(np.abs(a - b))),
            "decisions_equal": True, "tied_rows": int((_winners(a).sum(axis=1) > 1).sum())}
