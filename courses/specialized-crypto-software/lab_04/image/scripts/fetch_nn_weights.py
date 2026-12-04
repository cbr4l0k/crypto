#!/usr/bin/env python3
"""Download only the three pinned upstream EfficientNet weight files."""
from pathlib import Path
import hashlib
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
REV = "1baf974ea8fcf0b51802935d9acbe59903d06845"
MODELS = ("effnetb0-init", "effnetb0-A-alaska2-lsbr", "effnetb0-A-alaska2-nsf5")
cache = ROOT / ".cache" / "aletheia-models"
cache.mkdir(parents=True, exist_ok=True)
for name in MODELS:
    # Each downloaded artifact gets its own directory, separate from helper code.
    directory = cache / name
    directory.mkdir(exist_ok=True)
    target = directory / f"{name}.h5"
    url = f"https://raw.githubusercontent.com/daniellerch/aletheia/{REV}/aletheia-models/{name}.h5"
    if not target.exists():
        temporary = directory / "download.part"
        request = urllib.request.Request(url, headers={"User-Agent": "image-steganalysis-lab"})
        with urllib.request.urlopen(request, timeout=120) as response, temporary.open("wb") as stream:
            while chunk := response.read(1024 * 1024):
                stream.write(chunk)
        with temporary.open("rb") as stream:
            if stream.read(8) != b"\x89HDF\r\n\x1a\n":
                raise RuntimeError(f"Not an HDF5 weight file: {url}")
        temporary.rename(target)
    print(f"{name}: bytes={target.stat().st_size}; SHA256={hashlib.sha256(target.read_bytes()).hexdigest()}")
    print(f"source={url}")
# Aletheia looks for initialization weights beside its installed package.
import sysconfig
link = Path(sysconfig.get_paths()["purelib"]) / "aletheia-models"
link.mkdir(exist_ok=True)
for name in MODELS:
    destination = link / f"{name}.h5"
    if not destination.exists():
        destination.symlink_to(cache / name / f"{name}.h5")
