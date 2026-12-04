"""Download pinned upstream sources, training evidence, and the pretrained checkpoint."""
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
COMMIT = "d246c311f071c0c30ffc84f7dd8fa9b6630dd872"
RUN = "Steganalysis/logs/MUSDB_LSB_5_Random_Adaptive_ContentSalt/CNN_D5_F64_LR0.0001_20260611-170236/run_10"
CHECKPOINT = RUN + "/best_model.keras"
TARGET = ROOT / ".cache/audio-steganograph-source"
EVIDENCE = ROOT / ".cache/audio-steganograph-pretrained-evidence"
MODEL = ROOT / ".cache/audio-steganograph-pretrained-checkpoint/best_model.keras"
FILES = ["train.py", "requirements.txt", "Steganalysis/models.py",
         "Steganalysis/features.py", "Steganalysis/dataset.py", "Steganalysis/trainer.py"]
metadata = ROOT / ".cache/audio-steganograph-metadata"
metadata.mkdir(parents=True, exist_ok=True)
tree = metadata / "tree.json"
if not tree.exists():
    url = f"https://api.github.com/repos/nthai-cit/audio-steganograph/git/trees/{COMMIT}?recursive=1"
    with urlopen(url, timeout=60) as response:
        tree.write_bytes(response.read())
blobs = {item["path"]: item for item in json.loads(tree.read_text())["tree"] if item["type"] == "blob"}
assert blobs[CHECKPOINT]["size"] == 76983010
assert blobs[CHECKPOINT]["sha"] == "a77f4d3cfadb205c97c8232419305070a74d3d3d"


def fetch(name, path):
    expected = blobs[name]
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        url = f"https://raw.githubusercontent.com/nthai-cit/audio-steganograph/{COMMIT}/{name}"
        temporary = path.with_suffix(path.suffix + ".part")
        with urlopen(url, timeout=180) as response, temporary.open("wb") as output:
            while chunk := response.read(1024 * 1024):
                output.write(chunk)
        content = temporary.read_bytes()
        digest = hashlib.sha1(f"blob {len(content)}\0".encode() + content).hexdigest()
        if len(content) != expected["size"] or digest != expected["sha"]:
            raise RuntimeError(f"Download size/blob mismatch: {name}; got {len(content)} bytes, {digest}")
        temporary.replace(path)
    content = path.read_bytes()
    digest = hashlib.sha1(f"blob {len(content)}\0".encode() + content).hexdigest()
    if len(content) != expected["size"] or digest != expected["sha"]:
        raise RuntimeError(f"Cached size/blob mismatch: {path}")
    print(f"{path.relative_to(ROOT)}: bytes={len(content)}, git_blob={digest}, sha256={hashlib.sha256(content).hexdigest()}", flush=True)


for name in FILES:
    fetch(name, TARGET / name)
for name in ["README.md", "corpus_split_protocol.txt", "AudioStego/exp/stego_core.py",
             "AudioStego/exp/run_case_limited.py", RUN + "/experiment_results.csv",
             RUN + "/training_history.csv"]:
    fetch(name, EVIDENCE / name)
fetch(CHECKPOINT, MODEL)
(TARGET / "COMMIT").write_text(COMMIT + "\n")
