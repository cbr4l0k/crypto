#!/usr/bin/env python3
"""Lossless copies, equal center crops, and paired whole-image ground truth."""
from pathlib import Path
import hashlib
import json
import tarfile

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
FILES = ("pan", "hidden_pan", "hidden_f5_pan")
CROP = (1280, 1280, 1792, 1792)
for directory in ("data/png", "data/crops"):
    (ROOT / directory).mkdir(parents=True, exist_ok=True)
cover = np.asarray(Image.open(ROOT / "data/pan.bmp").convert("RGB"))
print("Coordinates are zero-based; RGB channel values, not file bytes. Bit 0 is LSB.")
print("Image shape:", cover.shape, "RGB values:", cover.size)
for name in FILES:
    path = ROOT / f"data/{name}.bmp"
    image = Image.open(path).convert("RGB")
    values = np.asarray(image)
    assert values.shape == cover.shape, f"Different dimensions: {name}"
    image.save(ROOT / f"data/png/{name}.png")
    image.crop(CROP).save(ROOT / f"data/crops/{name}.png")
    assert np.array_equal(values, np.asarray(Image.open(ROOT / f"data/png/{name}.png")))
    assert np.array_equal(values[1280:1792, 1280:1792],
                          np.asarray(Image.open(ROOT / f"data/crops/{name}.png")))
    delta = values ^ cover
    changed = delta != 0
    print(f"\n{name}.bmp SHA256={hashlib.sha256(path.read_bytes()).hexdigest()}")
    print(f"changed_values={changed.sum()}/{values.size} fraction={changed.mean():.9f} ({100 * changed.mean():.6f}%)")
    print("changed_values_by_channel_RGB=", changed.sum(axis=(0, 1)).tolist())
    print("changed_pixels=", int(changed.any(axis=2).sum()), "/", changed.shape[0] * changed.shape[1])
    print("bit_plane_changed_counts_0_to_7=", [int(((delta >> bit) & 1).sum()) for bit in range(8)])
    if changed.any():
        rows, columns, _ = np.nonzero(changed)
        print(f"changed bounding box: x={columns.min()}..{columns.max()}, y={rows.min()}..{rows.max()}; first/last flat RGB index={np.flatnonzero(changed)[[0, -1]].tolist()}")
    print("changed fractions by row quarter:", [float(part.mean()) for part in np.array_split(changed, 4)])
    print("center crop changed fraction=", float(changed[1280:1792, 1280:1792].mean()))
    if name == "hidden_pan":
        packed = np.packbits(values.reshape(-1) & 1).tobytes()
        length = int.from_bytes(packed[:4], "little")
        assert 0 < length <= len(packed) - 4, "Invalid LSB payload length"
        payload = packed[4:4 + length]
        end = 8 * (length + 4)
        print("LSB header length=", length, "bytes; occupied carriers=", end, "fraction=", end / values.size)
        print("payload first 64 bytes=", repr(payload[:64]))
        print("payload SHA256=", hashlib.sha256(payload).hexdigest())
        print("payload ASCII-hex fraction=", float(np.isin(np.frombuffer(payload, dtype=np.uint8), list(b"0123456789abcdef")).mean()))
        print("changed values beyond claimed payload=", int(changed.reshape(-1)[end:].sum()))
        assert not (delta & 254).any(), "The saved LSB file changed higher bits"
        assert not changed.reshape(-1)[end:].any(), "Changes outside the LSB payload"
print("\nCenter crop: x=[1280,1792), y=[1280,1792), 512x512; no scaling.")
print("Full PNG and crop pixels match decoded BMP pixels: yes (all three files).")
with tarfile.open(ROOT / "data/image_analisis.hexproj") as project:
    for member in project.getmembers():
        if member.isfile() and member.name.endswith("data_processor.json"):
            obj = json.load(project.extractfile(member))
            output = ROOT / "data" / ("project_" + member.name.replace("/", "_"))
            output.write_text(json.dumps(obj, indent=2))
