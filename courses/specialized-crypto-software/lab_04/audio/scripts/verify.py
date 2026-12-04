"""Verify pinned sources/checkpoint, extraction, exact clip bytes, and every NN score."""
import hashlib
import importlib.util
import json
import wave
from pathlib import Path

import keras
import numpy as np
import tensorflow as tf

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".cache/audio-steganograph-source"
MODEL = ROOT / ".cache/audio-steganograph-pretrained-checkpoint/best_model.keras"
COMMIT = "d246c311f071c0c30ffc84f7dd8fa9b6630dd872"
MODEL_SHA256 = "5c1cc3e49c29de6449aa77dab496f008d3e728ec13b290b73b16364db1917f6b"
assert (SOURCE / "COMMIT").read_text().strip() == COMMIT
tree = json.loads((ROOT / ".cache/audio-steganograph-metadata/tree.json").read_text())
blobs = {item["path"]: item["sha"] for item in tree["tree"] if item["type"] == "blob"}
for name in ["Steganalysis/models.py", "Steganalysis/features.py", "Steganalysis/dataset.py", "Steganalysis/trainer.py"]:
    content = (SOURCE / name).read_bytes()
    digest = hashlib.sha1(f"blob {len(content)}\0".encode() + content).hexdigest()
    assert digest == blobs[name], name
print("PASS: CNN, extractor, dataset labels, and trainer source match pinned repository blobs.", flush=True)
content = MODEL.read_bytes()
assert len(content) == 76983010
assert hashlib.sha256(content).hexdigest() == MODEL_SHA256
assert hashlib.sha1(f"blob {len(content)}\0".encode() + content).hexdigest() == "a77f4d3cfadb205c97c8232419305070a74d3d3d"
print("PASS: original pretrained checkpoint size, Git blob, and SHA-256 match; no conversion or retraining.", flush=True)
raw = (ROOT / "outputs/sample-12s_hidden_stegolsb.bin").read_bytes()
assert int.from_bytes(raw[:4], "little") == 140000
assert hashlib.sha256(raw[4:]).hexdigest() == "fc2ccb7861aed56e4a67db0843106c21692d90403d41d2619ea6e29d8ed3f844"
print("PASS: stego-lsb adapter recovers the exact known 140000-byte payload.", flush=True)
for stem in ["sample-12s", "sample-12s_hidden"]:
    raw = (ROOT / "outputs" / f"{stem}_unadapted.bin").read_bytes()
    assert int.from_bytes(raw[:4], "little") == 0
    print(f"Unadapted WAV CLI, {stem}: stored length=0 (wrong byte selected).", flush=True)

spec = importlib.util.spec_from_file_location("upstream_features", SOURCE / "Steganalysis/features.py")
features = importlib.util.module_from_spec(spec)
spec.loader.exec_module(features)
tf.config.threading.set_intra_op_parallelism_threads(2)
tf.config.threading.set_inter_op_parallelism_threads(1)
model = keras.models.load_model(MODEL, compile=False, safe_mode=True)
assert model.input_shape == (None, 128, 216, 1)
assert [layer.filters for layer in model.layers if isinstance(layer, keras.layers.Conv2D)] == [64, 128, 256, 512, 1024]
assert not any(isinstance(layer, keras.layers.Bidirectional) for layer in model.layers)
assert model.layers[-1].activation.__name__ == "sigmoid"
report = json.loads((ROOT / "outputs/pretrained_nn_scores.json").read_text())
assert report["commit"] == COMMIT
assert report["checkpoint_sha256"] == MODEL_SHA256
assert report["checkpoint_bytes"] == len(content)
assert report["parameters"] == model.count_params() == 6408705
assert {result["file"] for result in report["results"]} == {"sample-12s.wav", "sample-12s_hidden.wav"}


def prediction(path):
    X = features.get_adaptive_spectrogram(str(path))
    assert X.shape == (128, 216, 1) and np.isfinite(X).all()
    return float(model.predict(X.astype(np.float32)[None], verbose=0).ravel()[0])


for result in report["results"]:
    original = ROOT / "data" / result["file"]
    with wave.open(str(original), "rb") as wav:
        params = wav.getparams()
        audio = wav.readframes(params.nframes)
    assert result["frames"] == params.nframes
    assert result["sample_rate"] == params.framerate == 44100
    assert len(result["clips"]) == 3
    assert result["original_file_flagged"] == (result["original_file_score"] > 0.5)
    assert abs(prediction(original) - result["original_file_score"]) < 1e-6
    assert abs(result["original_file_score"] - result["clips"][0]["score"]) < 1e-6
    cursor = 0
    for index, clip in enumerate(result["clips"]):
        assert clip["clip"] == index and clip["start_frame"] == cursor
        assert clip["frames"] == min(5 * params.framerate, params.nframes - cursor)
        assert clip["start_seconds"] == cursor / params.framerate
        assert clip["seconds"] == clip["frames"] / params.framerate
        assert clip["flagged"] == (clip["score"] > 0.5)
        assert np.isfinite(clip["score"]) and 0 <= clip["score"] <= 1
        path = ROOT / ".cache/nn-pretrained-clips" / f"{Path(result['file']).stem}_{index:02d}.wav"
        with wave.open(str(path), "rb") as wav:
            assert wav.getnframes() == clip["frames"]
            assert wav.getframerate() == params.framerate
            assert wav.getsampwidth() == params.sampwidth and wav.getnchannels() == params.nchannels
            block_bytes = params.sampwidth * params.nchannels
            expected = audio[cursor * block_bytes:(cursor + clip["frames"]) * block_bytes]
            assert wav.readframes(wav.getnframes()) == expected
        assert abs(prediction(path) - clip["score"]) < 1e-6
        cursor += clip["frames"]
    assert cursor == params.nframes
    assert abs(np.mean([clip["score"] for clip in result["clips"]]) - result["mean_score"]) < 1e-9
print("PASS: independently reloaded checkpoint reproduces both original-file and all six window scores.", flush=True)
print("PASS: windows are exact, contiguous PCM slices including the tail; thresholds and means are correct.", flush=True)
print("LIMIT: upstream truncates 431 mel frames to 216 at 44100 Hz; sliced-file coverage is NOT full feature coverage.", flush=True)
