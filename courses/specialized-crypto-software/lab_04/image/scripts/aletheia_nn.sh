#!/usr/bin/env bash
# Pretrained inference on the full images; all installs stay in this area/container.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p outputs .cache/pip .cache/tmp .cache/matplotlib
if [[ "${1:-}" != --inside && "${1:-}" != --setup ]]; then
  # Only download/setup needs the host's loopback HTTP proxy; inference is offline.
  if ! podman run --rm --network host -v "$PWD:/work:Z" -w /work \
    docker.io/library/python:3.11-slim bash scripts/aletheia_nn.sh --setup \
    > outputs/aletheia_nn_setup.txt 2>&1; then
    printf 'Container setup failed; see outputs/aletheia_nn_setup.txt\n' | tee outputs/aletheia_nn.txt
    exit 1
  fi
  podman run --rm --network none -v "$PWD:/work:Z" -w /work \
    docker.io/library/python:3.11-slim bash scripts/aletheia_nn.sh --inside \
    2>&1 | tee outputs/aletheia_nn.txt
  exit "${PIPESTATUS[0]}"
fi
export PIP_CACHE_DIR=/work/.cache/pip TMPDIR=/work/.cache/tmp
export MPLCONFIGDIR=/work/.cache/matplotlib CUDA_VISIBLE_DEVICES=-1
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2
export TF_NUM_INTRAOP_THREADS=2 TF_NUM_INTEROP_THREADS=1 TF_CPP_MIN_LOG_LEVEL=2
PY=/work/.cache/aletheia-py311/bin/python
if [[ "${1:-}" == --setup ]]; then
  # Save libmagic and its database for the separate network-disabled container.
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq --no-install-recommends libmagic1
  mkdir -p .cache/aletheia-runtime
  cp -L /usr/lib/*/libmagic.so.1 .cache/aletheia-runtime/libmagic.so.1
  cp -L /usr/share/misc/magic.mgc .cache/aletheia-runtime/magic.mgc
  [[ -x "$PY" ]] || python -I -m venv /work/.cache/aletheia-py311
  "$PY" -I -m pip install 'tensorflow-cpu==2.15.1' 'numpy==1.26.4' \
    scipy pandas imageio Pillow efficientnet h5py scikit-learn hdf5storage matplotlib python-magic wheel
  "$PY" -I -m pip install --no-deps --no-build-isolation /work/tools/aletheia-src
  "$PY" -I scripts/fetch_nn_weights.py
  exit 0
fi
export LD_LIBRARY_PATH=/work/.cache/aletheia-runtime
export MAGIC=/work/.cache/aletheia-runtime/magic.mgc
"$PY" -I scripts/fetch_nn_weights.py
"$PY" -I -c 'import sys,tensorflow as tf,numpy as np; print("Python",sys.version); print("TensorFlow",tf.__version__,"NumPy",np.__version__)'
printf 'Aletheia revision: 1baf974ea8fcf0b51802935d9acbe59903d06845\n'
printf 'Input: full 3072x3072 lossless PNG copies; Aletheia averages its 36 512x512 patch scores. No resizing or JPEG encoding.\n'
failed=0
run_tool() {
  local code status log
  log=$(mktemp /work/.cache/tmp/run.XXXXXX)
  printf 'command:'; printf ' %q' "$@"; printf '\n'
  if "$@" > "$log" 2>&1; then code=0; else code=$?; fi
  cat "$log"
  status=completed
  if [[ "$code" != 0 ]] || grep -Eq '(^ERROR:|^Error,|Traceback|ModuleNotFoundError|WARNING: model file not found)' "$log"; then
    status=failed
  fi
  printf 'exit=%s; status=%s\n' "$code" "$status"
  rm "$log"
  [[ "$status" == completed ]]
}
for model in effnetb0-A-alaska2-lsbr effnetb0-A-alaska2-nsf5; do
  for file in pan hidden_pan hidden_f5_pan; do
    printf '\n### %s %s.png\n' "$model" "$file"
    if ! run_tool timeout 1800 "$PY" -I -u tools/aletheia-src/aletheia.py \
      effnetb0-predict "data/png/$file.png" ".cache/aletheia-models/$model/$model.h5" CPU; then
      failed=1
    fi
  done
done
printf '\n### WS/triples container probe (optional; Octave is not installed)\n'
for attack in ws triples; do
  for file in pan hidden_pan hidden_f5_pan; do
    printf '\n### %s %s.png\n' "$attack" "$file"
    printf 'y\n' | run_tool timeout 60 "$PY" -I -u tools/aletheia-src/aletheia.py \
      "$attack" "data/crops/$file.png" || true
  done
done
exit "$failed"
