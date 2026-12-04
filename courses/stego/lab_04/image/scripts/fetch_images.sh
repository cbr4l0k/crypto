#!/usr/bin/env bash
# Download the three test BMPs from my ImHex plugin repo and check their SHA-256.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data
BASE=https://raw.githubusercontent.com/cbr4l0k/stegoooo-ImHex-Plugin/master/exercise
while read -r sha name; do
  if [[ ! -f "data/$name" ]]; then
    curl -fsSL --retry 3 -o "data/$name.part" "$BASE/$name"
    mv "data/$name.part" "data/$name"
  fi
  echo "$sha  data/$name" | sha256sum -c -
done <<'EOF'
e90be68ad20a427bb6bd798df87460372f880b2799435ba57bcce438404c6b8e pan.bmp
9d92a38cf476b94f3e817ea69e05b5172cfe6685e48d4885642134c0b2021ae6 hidden_pan.bmp
e523e408c07f98748ab3b0bcda8167b207bb839e08680839e1f226d7ce45e05a hidden_f5_pan.bmp
EOF
