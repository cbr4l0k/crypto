#!/bin/sh
set -eu
cd /work
export PIP_CACHE_DIR=/work/.cache/pip
export NUMBA_CACHE_DIR=/work/.cache/numba
export KERAS_HOME=/work/.cache/keras
export CUDA_VISIBLE_DEVICES=-1
export TF_CPP_MIN_LOG_LEVEL=2
export TF_DETERMINISTIC_OPS=1
export OMP_NUM_THREADS=2
export OPENBLAS_NUM_THREADS=2
VENV=/work/.cache/venv311-pretrained
mkdir -p outputs .cache/apt
if [ "${1:-run}" = setup ]; then
    if [ ! -x "$VENV/bin/python" ]; then
        python -I -m venv "$VENV"
    fi
    "$VENV/bin/python" -I -m pip install -r scripts/requirements-pretrained.txt > outputs/install_pretrained.txt 2>&1
    python -I scripts/fetch_nn.py > outputs/fetch_pretrained.txt 2>&1
    set -- .cache/apt/sox_*.deb
    if [ ! -f "$1" ]; then
        { apt-get update; apt-get -o Dir::Cache::archives=/work/.cache/apt --download-only install -y --no-install-recommends sox; } > outputs/download_sox.txt 2>&1
    fi
    exit 0
fi
# This stage runs without networking; install only the already cached SoX packages.
dpkg -i .cache/apt/*.deb > outputs/install_sox.txt 2>&1
{
    "$VENV/bin/stegolsb" --version
    "$VENV/bin/stegolsb" wavsteg -r -i data/sample-12s.wav -o outputs/sample-12s_unadapted.bin -n 1 -b 140004
    "$VENV/bin/stegolsb" wavsteg -r -i data/sample-12s_hidden.wav -o outputs/sample-12s_hidden_unadapted.bin -n 1 -b 140004
} > outputs/stegolsb_cli_unadapted.txt 2>&1
"$VENV/bin/python" -I scripts/check_recovery.py > outputs/stegolsb.txt 2>&1
{
    sox --version
    printf '\nCOVER: data/sample-12s.wav\n'
    sox data/sample-12s.wav -n stats -b 16
    printf '\nSTEGO: data/sample-12s_hidden.wav\n'
    sox data/sample-12s_hidden.wav -n stats -b 16
} > outputs/sox.txt 2>&1
"$VENV/bin/python" -I scripts/pretrained_nn.py > outputs/pretrained_nn.txt 2>&1
"$VENV/bin/python" -I scripts/verify.py > outputs/verification.txt 2>&1
{
    "$VENV/bin/python" -I -X pycache_prefix=/work/.cache/pycache -m py_compile scripts/fetch_nn.py scripts/pretrained_nn.py scripts/check_recovery.py scripts/verify.py
    sh -n scripts/run.sh scripts/run_container.sh
} > outputs/syntax_checks.txt 2>&1
printf 'Completed stego-lsb, SoX, pretrained CNN, and verification. See outputs/.\n'
