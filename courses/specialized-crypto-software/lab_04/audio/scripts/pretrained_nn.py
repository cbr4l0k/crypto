"""Score the student's WAVs with the published M5 checkpoint and unchanged extractor."""
import hashlib
import importlib.util
import json
import time
import wave
import zipfile
from pathlib import Path

import keras
import numpy as np
import tensorflow as tf

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".cache/audio-steganograph-source"
MODEL = ROOT / ".cache/audio-steganograph-pretrained-checkpoint/best_model.keras"
CLIPS = ROOT / ".cache/nn-pretrained-clips"
MODEL_SHA256 = "5c1cc3e49c29de6449aa77dab496f008d3e728ec13b290b73b16364db1917f6b"


def load_features():
    spec = importlib.util.spec_from_file_location("upstream_features", SOURCE / "Steganalysis/features.py")
    features = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(features)
    return features


def main():
    started = time.monotonic()
    tf.config.threading.set_intra_op_parallelism_threads(2)
    tf.config.threading.set_inter_op_parallelism_threads(1)
    assert MODEL.stat().st_size == 76983010
    assert hashlib.sha256(MODEL.read_bytes()).hexdigest() == MODEL_SHA256
    with zipfile.ZipFile(MODEL) as archive:
        metadata = json.loads(archive.read("metadata.json"))
        config = json.loads(archive.read("config.json"))
    (ROOT / "outputs/pretrained_checkpoint_config.txt").write_text(
        json.dumps({"metadata": metadata, "config": config}, indent=2) + "\n")
    model = keras.models.load_model(MODEL, compile=False, safe_mode=True)
    filters = [layer.filters for layer in model.layers if isinstance(layer, keras.layers.Conv2D)]
    assert filters == [64, 128, 256, 512, 1024]
    assert model.input_shape == (None, 128, 216, 1)
    assert model.output_shape == (None, 1)
    features = load_features()
    print("Tool: nthai-cit/audio-steganograph pretrained M5 CNN; no local training.", flush=True)
    print("Upstream commit:", (SOURCE / "COMMIT").read_text().strip(), flush=True)
    print(f"Checkpoint: bytes={MODEL.stat().st_size}, SHA-256={MODEL_SHA256}", flush=True)
    print(f"Checkpoint Keras={metadata['keras_version']}; runtime TensorFlow={tf.__version__}, Keras={keras.__version__}", flush=True)
    print(f"CNN: depth=5, filters={filters}, BiLSTM=False, parameters={model.count_params()}", flush=True)
    print("LSB_5 means method M5 (random/adaptive/content salt), NOT five LSBs.", flush=True)
    print("Unchanged extractor: native sample rate, mono, first 5s, tile short clips, high-pass 2kHz, log-mel 128x216.", flush=True)
    print("At 44100Hz, default hop=512 gives 431 time frames for 5s; upstream keeps only the first 216.", flush=True)
    print("Decision: score > 0.5 = stego (upstream threshold); scores are not calibrated probabilities.", flush=True)
    print("Primary score uses the original file (extractor reads first 5s); additional windows start at 0, 5, 10s.", flush=True)

    def score(path):
        X = features.get_adaptive_spectrogram(str(path))
        if X is None or X.shape != (128, 216, 1) or not np.isfinite(X).all():
            raise RuntimeError(f"Feature extraction failed: {path}")
        value = float(model.predict(X.astype(np.float32)[None], verbose=0).ravel()[0])
        if not np.isfinite(value) or not 0 <= value <= 1:
            raise RuntimeError(f"Invalid model score: {value}")
        return value

    results = []
    CLIPS.mkdir(parents=True, exist_ok=True)
    for name in ["sample-12s.wav", "sample-12s_hidden.wav"]:
        original = ROOT / "data" / name
        primary = score(original)
        with wave.open(str(original), "rb") as wav:
            params = wav.getparams()
            assert params.sampwidth == 2 and params.framerate == 44100 and params.nchannels == 2
            audio = wav.readframes(params.nframes)
        frame_bytes = params.sampwidth * params.nchannels
        step = params.framerate * 5
        rows = []
        for index, start in enumerate(range(0, params.nframes, step)):
            stop = min(start + step, params.nframes)
            path = CLIPS / f"{Path(name).stem}_{index:02d}.wav"
            with wave.open(str(path), "wb") as wav:
                wav.setparams(params)
                wav.writeframes(audio[start * frame_bytes:stop * frame_bytes])
            value = score(path)
            row = {"clip": index, "start_frame": start, "frames": stop - start,
                   "start_seconds": start / params.framerate,
                   "seconds": (stop - start) / params.framerate,
                   "score": value, "flagged": value > 0.5}
            rows.append(row)
            print(f"{name}: start={row['start_seconds']:.1f}s, seconds={row['seconds']:.6f}, score={value:.9f}, class={'stego' if row['flagged'] else 'cover'}", flush=True)
        mean = float(np.mean([row["score"] for row in rows]))
        print(f"{name}: original-file score={primary:.9f}; window mean={mean:.9f}; flagged={sum(row['flagged'] for row in rows)}/{len(rows)}", flush=True)
        results.append({"file": name, "frames": params.nframes, "sample_rate": params.framerate,
                        "original_file_score": primary, "original_file_flagged": primary > 0.5,
                        "clips": rows, "mean_score": mean})
    output = {"commit": (SOURCE / "COMMIT").read_text().strip(), "checkpoint_sha256": MODEL_SHA256,
              "checkpoint_bytes": MODEL.stat().st_size, "parameters": model.count_params(),
              "tensorflow": tf.__version__, "keras": keras.__version__, "results": results}
    (ROOT / "outputs/pretrained_nn_scores.json").write_text(json.dumps(output, indent=2) + "\n")
    print(f"Total checkpoint load, features, and inference seconds={time.monotonic() - started:.2f}", flush=True)


if __name__ == "__main__":
    main()
