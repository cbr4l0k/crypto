#!/usr/bin/env python3
"""Fetch pinned upstream GitHub files without a VCS CLI or bundled datasets."""
from pathlib import Path, PurePosixPath
import json
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
ALETHEIA_REV = "1baf974ea8fcf0b51802935d9acbe59903d06845"
STEGEXPOSE_REV = "e8312cb0973d2a97deffc771d8e5910df8494698"


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "image-steganalysis-lab"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


source = ROOT / "tools/aletheia-src"
if not (source / "aletheia.py").exists():
    source.mkdir(parents=True, exist_ok=False)
    tree = json.loads(fetch(f"https://api.github.com/repos/daniellerch/aletheia/git/trees/{ALETHEIA_REV}?recursive=1"))
    if tree.get("truncated"):
        raise RuntimeError("GitHub source tree was truncated")
    root_files = {"aletheia.py", "setup.py", "setup.cfg", "MANIFEST.in", "README.md", "LICENSE.txt", "requirements.txt"}
    for entry in tree["tree"]:
        path = PurePosixPath(entry["path"])
        if entry["type"] != "blob" or path.is_absolute() or ".." in path.parts:
            continue
        if str(path) not in root_files and not (path.parts[0] == "aletheialib" and path.suffix == ".py"):
            continue
        destination = source / str(path)
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(fetch(f"https://raw.githubusercontent.com/daniellerch/aletheia/{ALETHEIA_REV}/{path}"))
    print("Downloaded Aletheia source at Git revision", ALETHEIA_REV)

jar_dir = ROOT / "tools/StegExpose"
if not (jar_dir / "StegExpose.jar").exists():
    jar_dir.mkdir(parents=True, exist_ok=False)
    (jar_dir / "StegExpose.jar").write_bytes(fetch(f"https://raw.githubusercontent.com/b3dk7/StegExpose/{STEGEXPOSE_REV}/StegExpose.jar"))
    print("Downloaded StegExpose JAR at Git revision", STEGEXPOSE_REV)
