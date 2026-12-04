#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
REV=7c8ea51e89268d9a20399dca4bf32d663e638eb4
SOURCE=".cache/kitsune-source-7c8ea51/Kitsune-py-$REV"
mkdir -p .cache/pip outputs
if [[ ! -f "$SOURCE/Kitsune.py" ]]; then
    DOWNLOAD=$(mktemp -d "$ROOT/.cache/kitsune-download.XXXXXX")
    EXTRACT=$(mktemp -d "$ROOT/.cache/kitsune-extract.XXXXXX")
    curl -fsSL "https://codeload.github.com/ymirsky/Kitsune-py/tar.gz/$REV" -o "$DOWNLOAD/source.tar.gz"
    podman run --rm --network none -v "$ROOT:/work" docker.io/library/python:3.11-slim python -I -c \
        'import sys,tarfile; tarfile.open(sys.argv[1]).extractall(sys.argv[2], filter="data")' \
        "/work/${DOWNLOAD#"$ROOT/"}/source.tar.gz" "/work/${EXTRACT#"$ROOT/"}"
    mkdir -p .cache/kitsune-source-7c8ea51
    mv "$EXTRACT/Kitsune-py-$REV" "$SOURCE"
fi
podman run --rm --network host -v "$ROOT:/work" -w /work \
    -e PIP_CACHE_DIR=/work/.cache/pip docker.io/library/python:3.11-slim bash -c '
    set -eu
    if [ ! -x /work/.cache/kitsune-venv/bin/python ]; then
        python -I -m venv /work/.cache/kitsune-venv
    fi
    /work/.cache/kitsune-venv/bin/python -I -m pip install numpy==1.26.4 scipy==1.13.1 scapy==2.6.1 matplotlib==3.9.4 Cython==3.0.12
    ' > outputs/kitsune_install.txt 2>&1
podman run --rm --network none -v "$ROOT:/work" -w /work \
    -e OPENBLAS_NUM_THREADS=1 -e OMP_NUM_THREADS=1 -e MPLCONFIGDIR=/work/.cache/matplotlib \
    docker.io/library/python:3.11-slim /work/.cache/kitsune-venv/bin/python -I \
    /work/scripts/kitsune_check.py --source "/work/$SOURCE" > outputs/kitsune.txt 2>&1
printf 'Kitsune results: outputs/kitsune.txt; plot: outputs/kitsune_rmse.png\n'
