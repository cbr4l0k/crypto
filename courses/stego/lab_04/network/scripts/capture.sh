#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
SOURCE=${SOURCE:-/home/cbr4l0k/code/github.com/cbr4l0k/crypto/courses/stego/lab_03}
mkdir -p data/source outputs
# All build contexts and new writes stay inside this area.
cp "$SOURCE"/{client.py,server.py,tools.py,.env,Dockerfile,docker-compose.yml,really_important_message.txt} data/source/
podman build --network host --target server -t localhost/lab04-network-server data/source
podman build --network host --target client -t localhost/lab04-network-client data/source
podman build --network host -f scripts/tshark.Containerfile -t localhost/lab04-network-tshark scripts
PREFIX="lab04-net-$$"
NET="$PREFIX-net"
SERVER="$PREFIX-server"
CAPTURE="$PREFIX-capture"
CLIENT="$PREFIX-client"
COVER="$PREFIX-cover"
cleanup() {
    local status=$?
    # Remove namespace-sharing children before their server, in order.
    for container in "$CLIENT" "$CAPTURE" "$COVER" "$SERVER"; do
        podman rm -f --ignore --time 1 "$container" || status=1
    done
    podman network rm "$NET" || status=1
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
podman network create --internal "$NET"
podman run -d --name "$SERVER" --network "$NET" --network-alias server --env-file data/source/.env -e HOST=0.0.0.0 localhost/lab04-network-server
wait_log() {
    for ((i=0; i<100; i++)); do
        if podman logs "$1" 2>&1 | grep -q "$2"; then return; fi
        sleep .1
    done
    podman logs "$1"
    return 1
}
wait_log "$SERVER" 'Server listening'
start_capture() {
    # Container root is mapped to this unprivileged host user.
    podman run -d --name "$CAPTURE" --network "container:$SERVER" --cap-add NET_RAW,NET_ADMIN -v "$ROOT/data:/captures" localhost/lab04-network-tshark -i eth0 -f 'udp or tcp' -w "/captures/$1.pcapng" -a filesize:9500
    wait_log "$CAPTURE" 'Capturing on'
    sleep .3
}
stop_capture() {
    sleep .5
    podman kill --signal INT "$CAPTURE"
    podman wait "$CAPTURE"
    podman logs "$CAPTURE" > "outputs/capture_$1.txt" 2>&1
    podman rm "$CAPTURE"
    test -s "data/$1.pcapng"
    test "$(wc -c < "data/$1.pcapng")" -lt 10000000
}
start_capture stego
# A timeout prevents an indefinitely retrying handshake on a broken setup.
timeout 120 podman run --name "$CLIENT" --network "$NET" --env-file data/source/.env -e SERVER_HOST=server localhost/lab04-network-client > outputs/client.txt 2>&1
podman rm "$CLIENT"
stop_capture stego
podman logs "$SERVER" > outputs/server.txt 2>&1
podman run -d --name "$COVER" --network "container:$SERVER" -v "$ROOT/scripts:/helpers:ro" --entrypoint python localhost/lab04-network-server -I -u /helpers/cover_traffic.py server
wait_log "$COVER" 'Cover services ready'
start_capture cover
timeout 120 podman run --name "$CLIENT" --network "$NET" -v "$ROOT/scripts:/helpers:ro" --entrypoint python localhost/lab04-network-server -I -u /helpers/cover_traffic.py client server > outputs/cover_client.txt 2>&1
podman rm "$CLIENT"
stop_capture cover
podman logs "$COVER" > outputs/cover_server.txt 2>&1
printf 'Captured real socket traffic: data/cover.pcapng and data/stego.pcapng\n'
