#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p tools outputs
# Keep downloads, package caches and temporary build files inside this area.
export PIP_CACHE_DIR="$PWD/.cache/pip" TMPDIR="$PWD/.cache/tmp"
mkdir -p "$TMPDIR"
python3 -I -m venv --system-site-packages .venv
python3 -I scripts/fetch_tools.py
.venv/bin/python -I -m pip install numpy scipy pillow pandas matplotlib imageio python-magic
.venv/bin/python -I -m pip install --no-deps --no-build-isolation ./tools/aletheia-src
# Pretrained TensorFlow inference uses Python 3.11 in a rootless container instead.
printf 'For pretrained inference: bash scripts/aletheia_nn.sh (requires podman).\n'
command -v zsteg
command -v java
command -v binwalk
command -v exiftool
