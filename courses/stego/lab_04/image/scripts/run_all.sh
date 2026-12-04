#!/usr/bin/env bash
# Run from any directory: bash /absolute/path/to/image/scripts/run_all.sh
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p outputs data/png data/crops .cache/tmp .cache/matplotlib
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
export TMPDIR="$PWD/.cache/tmp" MPLCONFIGDIR="$PWD/.cache/matplotlib"
PY=.venv/bin/python
bash scripts/fetch_images.sh > outputs/fetch_images.txt 2>&1 || { cat outputs/fetch_images.txt; exit 1; }
if [[ ! -x "$PY" || ! -f tools/aletheia-src/aletheia.py || ! -f tools/StegExpose/StegExpose.jar ]]; then
  bash scripts/setup_tools.sh > outputs/setup.txt 2>&1 || exit 1
fi

# Some upstream commands print ERROR and exit 0; do not call those clean results.
run_tool() {
  local log code status
  log=$(mktemp "$PWD/outputs/.run.XXXXXX") || return 1
  printf 'command:'; printf ' %q' "$@"; printf '\n'
  "$@" > "$log" 2>&1
  code=$?
  cat "$log"
  status=completed
  if [[ "$code" != 0 ]] || grep -Eq '(^ERROR:|Traceback|ModuleNotFoundError|SystemStackError)' "$log"; then
    status=failed
  fi
  printf '\nexit=%s; status=%s\n' "$code" "$status"
  rm "$log"
  [[ "$status" == completed ]]
}

"$PY" -I scripts/prepare_data.py > outputs/ground_truth.txt 2>&1 || exit 1
{
  "$PY" -I -c 'import sys,shutil,importlib.metadata as m; print(sys.version); print("Aletheia",m.version("Aletheia")); print("numpy",m.version("numpy")); print("Pillow",m.version("Pillow")); print("octave:",shutil.which("octave")); print("zsteg:",shutil.which("zsteg"))'
  java -version
  binwalk --version
  printf 'ExifTool '; exiftool -ver
  printf 'Aletheia Git revision: 1baf974ea8fcf0b51802935d9acbe59903d06845\nStegExpose Git revision: e8312cb0973d2a97deffc771d8e5910df8494698\n'
} > outputs/versions.txt 2>&1
# Extra Ruby stack avoids zpng's recursive decoder error on these full PNGs.
{
  for f in data/png/pan.png data/png/hidden_pan.png data/png/hidden_f5_pan.png; do
    printf '\n### %s\n' "$f"
    run_tool env RUBY_THREAD_VM_STACK_SIZE=33554432 timeout 90 zsteg -a "$f"
  done
} > outputs/zsteg.txt 2>&1 &
zsteg_pid=$!
{
  failed=0
  for name in pan hidden_pan hidden_f5_pan; do
    printf '\n### binwalk data/%s.bmp\n' "$name"
    # Clear the previous JSON so a failed rerun cannot reuse stale hits.
    if [[ -f "outputs/binwalk_$name.json" ]]; then rm "outputs/binwalk_$name.json"; fi
    run_tool timeout 90 binwalk --search-all --threads 2 \
      --log "outputs/binwalk_$name.json" "data/$name.bmp" || failed=1
    printf '\n### exiftool data/%s.bmp\n' "$name"
    run_tool timeout 30 exiftool -s -FileType -MIMEType '-FileSize#' -BMPVersion \
      -ImageWidth -ImageHeight -BitDepth -Compression -ImageLength \
      -ProfileDescription -Comment -Warning -Error "data/$name.bmp" || failed=1
  done
  exit "$failed"
} > outputs/binwalk.txt 2>&1 &
binwalk_pid=$!
{
  # Supporting evidence only: not counted as a separate toolkit.
  for attack in spa rs ws triples; do
    for f in data/crops/pan.png data/crops/hidden_pan.png data/crops/hidden_f5_pan.png; do
      printf '\n### %s %s\n' "$attack" "$f"
      # y accepts the downloaded WS/TRIPLES public-domain terms.
      printf 'y\n' | run_tool timeout 90 "$PY" -I -u tools/aletheia-src/aletheia.py "$attack" "$f"
    done
  done
} > outputs/aletheia_statistical.txt 2>&1 &
stat_pid=$!
{
  # Remove the prior CSV first so a failed rerun cannot display stale scores.
  if [[ -f outputs/stegexpose.csv ]]; then rm outputs/stegexpose.csv; fi
  run_tool timeout 1800 java -jar tools/StegExpose/StegExpose.jar data/png default 0.2 outputs/stegexpose.csv
  if [[ -f outputs/stegexpose.csv ]]; then cat outputs/stegexpose.csv; fi
} > outputs/stegexpose.txt 2>&1
nn_status=0
bash scripts/aletheia_nn.sh || nn_status=$?
wait "$zsteg_pid"
wait "$binwalk_pid" || nn_status=1
wait "$stat_pid"
"$PY" -I scripts/check_results.py > outputs/verification.txt 2>&1 || exit 1
printf 'Finished. Raw outputs include exit codes and completed/failed status.\nA failed detector is unavailable, not a clean-image result.\n'
exit "$nn_status"
