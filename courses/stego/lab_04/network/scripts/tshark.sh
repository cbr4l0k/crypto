#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
podman run --rm localhost/lab04-network-tshark --version
for name in cover stego; do
    printf '\nFILE: data/%s.pcapng\n' "$name"
    podman run --rm --network none -v "$ROOT:/work:ro" localhost/lab04-network-tshark -n -r "/work/data/$name.pcapng" -q -z io,phs -z conv,udp -z conv,tcp -z plen,tree
    podman run --rm --network none -v "$ROOT:/work:ro" localhost/lab04-network-tshark -n -r "/work/data/$name.pcapng" -Y udp -T fields -E header=y -E separator=/t -e frame.time_epoch -e ip.src -e ip.dst -e udp.srcport -e udp.dstport -e udp.length > "outputs/${name}_udp.tsv"
done
