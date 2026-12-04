"""Normal socket traffic on the private lab network, without a secret."""
import http.client
from http.server import BaseHTTPRequestHandler, HTTPServer
import os
import random
import socket
import struct
import sys
import threading
import time


def udp_service(port, dns=False):
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.bind(('0.0.0.0', port))
        while True:
            data, peer = sock.recvfrom(2048)
            if dns:
                # A normal DNS A response to the one-question lab query.
                data = data[:2] + struct.pack('!5H', 0x8180, 1, 1, 0, 0) + data[12:] + bytes.fromhex('c00c000100010000003c0004') + socket.inet_aton('192.0.2.1')
            sock.sendto(data, peer)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = b'Normal lab HTTP response. No hidden message.\n'
        self.send_response(200)
        self.send_header('Content-Type', 'text/plain')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


if sys.argv[1] == 'server':
    threading.Thread(target=udp_service, args=(3001,), daemon=True).start()
    threading.Thread(target=udp_service, args=(53, True), daemon=True).start()
    print('Cover services ready: UDP/3001 DNS/53 HTTP/8080', flush=True)
    HTTPServer(('0.0.0.0', 8080), Handler).serve_forever()
else:
    host = socket.gethostbyname(sys.argv[2])
    rng = random.Random(42)
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.settimeout(3)
        for _ in range(512):
            payload = os.urandom(rng.randrange(1, 1425))
            sock.sendto(payload, (host, 3001))
            assert sock.recvfrom(2048)[0] == payload
            time.sleep(.002)
    print('512 UDP echo requests/replies, stable source port', flush=True)
    # Benign negative control: opening new sockets also creates port churn.
    for _ in range(128):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(3)
            payload = os.urandom(rng.randrange(1, 1425))
            sock.sendto(payload, (host, 3001))
            assert sock.recvfrom(2048)[0] == payload
    print('128 UDP echo requests/replies, new socket per request (benign churn)', flush=True)
    for i in range(64):
        query = struct.pack('!6H', i, 0x0100, 1, 0, 0, 0) + b'\x03lab\x07example\x00' + struct.pack('!2H', 1, 1)
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(3)
            sock.sendto(query, (host, 53))
            assert sock.recvfrom(2048)[0][:2] == query[:2]
    print('64 local DNS requests/replies for lab.example', flush=True)
    for _ in range(24):
        conn = http.client.HTTPConnection(host, 8080, timeout=3)
        conn.request('GET', '/')
        response = conn.getresponse()
        assert response.status == 200
        response.read()
        conn.close()
    print('24 local HTTP GET requests, all HTTP 200', flush=True)
