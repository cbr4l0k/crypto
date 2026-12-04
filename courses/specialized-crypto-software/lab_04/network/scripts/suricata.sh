#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
podman run --rm --network none docker.io/jasonish/suricata -V
for name in cover stego; do
    printf '\nFILE: data/%s.pcapng\n' "$name"
    # Only these known output directories are refreshed between runs.
    mkdir -p "outputs/suricata_$name"
    rm -f "outputs/suricata_$name/"{eve.json,fast.log,stats.log,suricata.log}
    podman run --rm --network none -v "$ROOT:/work" docker.io/jasonish/suricata -r "/work/data/$name.pcapng" -S /work/scripts/channel.rules -l "/work/outputs/suricata_$name" --runmode single -k none --set unix-command.enabled=no
    printf '\nfast.log:\n'
    if test -s "outputs/suricata_$name/fast.log"; then
        while IFS= read -r line; do printf '%s\n' "$line"; done < "outputs/suricata_$name/fast.log"
    else
        printf '(no alerts)\n'
    fi
done
