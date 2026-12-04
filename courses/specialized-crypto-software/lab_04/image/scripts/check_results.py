#!/usr/bin/env python3
"""Check that the saved lab outputs support this report; not a detector."""
from pathlib import Path
import ast
import csv
import json
import re
from collections import Counter

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]

def output(name):
    return (ROOT / "outputs" / name).read_text()

for path in (ROOT / "scripts").glob("*.py"):
    ast.parse(path.read_text())
print("Python helper syntax: OK")

truth = output("ground_truth.txt")
for expected in ("changed_values=8387514/28311552", "changed_values=27123000/28311552",
                 "LSB header length= 2097152", "payload ASCII-hex fraction= 1.0",
                 "changed values beyond claimed payload= 0",
                 "Full PNG and crop pixels match decoded BMP pixels: yes"):
    assert expected in truth, expected
for name in ("pan", "hidden_pan", "hidden_f5_pan"):
    with Image.open(ROOT / f"data/{name}.bmp") as image:
        expected = np.asarray(image.convert("RGB"))[1280:1792, 1280:1792]
    with Image.open(ROOT / f"data/crops/{name}.png") as crop:
        assert np.array_equal(expected, np.asarray(crop)), name
print("Whole-image counts, LSB length, and actual identical center-crop preparation: OK")

zsteg = output("zsteg.txt")
assert zsteg.count("exit=0; status=completed") == 3
assert 'b1,rgb,lsb,xy' in zsteg and '36f3fde3a19fe2e78cd9e3f04a3afb4d' in zsteg
assert "file: zlib compressed data" in zsteg
print("zsteg: three full scans completed; LSB payload prefix found")

binwalk = output("binwalk.txt")
assert binwalk.count("exit=0; status=completed") == 6
assert "status=failed" not in binwalk
assert binwalk.count("Windows V5") == 1 and binwalk.count("Windows V3") == 2
assert binwalk.count("sRGB EOTF with DCI-P3 Color Gamut") == 1
for name in ("pan", "hidden_pan", "hidden_f5_pan"):
    records = json.loads(output(f"binwalk_{name}.json"))
    analyses = [record["Analysis"] for record in records if "Analysis" in record]
    assert len(analyses) == 1
    analysis = analyses[0]
    assert Path(analysis["file_path"]).name == f"{name}.bmp"
    hits = analysis["file_map"]
    assert hits and all(0 <= hit["offset"] < (ROOT / f"data/{name}.bmp").stat().st_size for hit in hits)
    print(f"Binwalk {name}.bmp: {len(hits)} signature hits; {dict(Counter(hit['name'] for hit in hits))}")
print("Binwalk + ExifTool: three scans and three metadata checks completed; hits are not proof of a payload")

stats = output("aletheia_statistical.txt")
assert stats.count("status=completed") == 6
assert stats.count("exit=0; status=failed") == 6
assert stats.count("ERROR: you need to install Octave") == 6
assert stats.count("No hidden data found") == 4
assert stats.count("Hidden data found in channel") == 6
print("Aletheia: six SPA/RS runs completed; six WS/triples runs correctly marked failed")

with (ROOT / "outputs/stegexpose.csv").open() as stream:
    rows = {row["File name"]: row for row in csv.DictReader(line for line in stream if line.strip())}
assert len(rows) == 3
for name, expected in (("pan.png", "false"), ("hidden_pan.png", "true"), ("hidden_f5_pan.png", "false")):
    assert rows[name]["Above stego threshold?"] == expected
print("StegExpose: cover and F5 below threshold; LSB above threshold")

nn = output("aletheia_nn.txt")
assert "TensorFlow 2.15.1 NumPy 1.26.4" in nn
assert nn.count("SHA256=") == 3
assert nn.count("exit=0; status=completed") == 6
assert nn.count("ERROR: you need to install Octave") == 6
assert nn.count("exit=0; status=failed") == 6
expected_scores = {
    "effnetb0-A-alaska2-lsbr": {"pan": 0.667, "hidden_pan": 0.887, "hidden_f5_pan": 0.0},
    "effnetb0-A-alaska2-nsf5": {"pan": 0.841, "hidden_pan": 0.834, "hidden_f5_pan": 0.997},
}
for model, expected in expected_scores.items():
    for name in ("pan", "hidden_pan", "hidden_f5_pan"):
        marker = f"### {model} {name}.png\n"
        section = nn.split(marker, 1)[1].split("\n###", 1)[0]
        assert "Loading .cache/aletheia-models/" in section
        assert "status=completed" in section
        score = re.search(rf"^data/png/{name}\.png ([0-9.]+)$", section, re.MULTILINE)
        assert score is not None, marker
        value = float(score[1])
        assert 0 <= value <= 1
        assert abs(value - expected[name]) < 0.0005, (model, name, value)
        print(f"Pretrained {model} {name}: score={value:.3f}; {'stego' if value > 0.5 else 'cover'}")
print("Pretrained NN: six actual predictions; six optional WS/triples probes unavailable")
print("Verification passed. These checks do not establish general detection accuracy.")
