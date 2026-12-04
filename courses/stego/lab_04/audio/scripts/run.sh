#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p outputs
{ binwalk data/sample-12s.wav; binwalk data/sample-12s_hidden.wav; } > outputs/binwalk.txt 2>&1
# Host networking is used only for dependency/source/checkpoint downloads.
podman run --rm --network host -v "$PWD:/work:Z" -w /work \
    docker.io/library/python:3.11-slim sh /work/scripts/run_container.sh setup
podman run --rm --network none -v "$PWD:/work:Z" -w /work \
    docker.io/library/python:3.11-slim sh /work/scripts/run_container.sh run
