#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
mkdir -p data outputs
if [[ -n "${1:-}" && "${1:-}" != '--reuse-captures' ]]; then
    printf 'Usage: bash scripts/run_all.sh [--reuse-captures]\n' >&2
    exit 2
fi
# Existing evidence is always reused; capture.sh is a separate, explicit action.
test -s data/cover.pcapng && test -s data/stego.pcapng
podman build --network host -f scripts/python.Containerfile -t localhost/lab04-network-python scripts > outputs/python_install.txt 2>&1
if ! podman image exists docker.io/jasonish/suricata:latest; then
    podman pull docker.io/jasonish/suricata:latest > outputs/suricata_install.txt 2>&1
fi
bash scripts/tshark.sh > outputs/tshark.txt 2>&1
podman run --rm --network none --env-file data/source/.env -v "$ROOT:/work" localhost/lab04-network-python /work/scripts/capture_check.py > outputs/decode.txt 2>&1
cat outputs/decode.txt >> outputs/tshark.txt
podman run --rm --network none -v "$ROOT:/work:ro" localhost/lab04-network-python /work/scripts/nfstream_check.py /work/data/cover.pcapng /work/data/stego.pcapng > outputs/nfstream.txt 2>&1
bash scripts/suricata.sh > outputs/suricata.txt 2>&1
bash scripts/kitsune.sh
podman run --rm --network none -v "$ROOT:/work:ro" --entrypoint python localhost/lab04-network-python -I -m pip freeze > outputs/versions.txt
podman image inspect localhost/lab04-network-tshark localhost/lab04-network-python localhost/lab04-network-client localhost/lab04-network-server docker.io/jasonish/suricata:latest > outputs/images.json
podman run --rm --network none -v "$ROOT:/work:ro" localhost/lab04-network-python /work/scripts/verify.py > outputs/verification.txt 2>&1
printf 'Finished: real captures, four containerized tools, decoded-message check.\n'
