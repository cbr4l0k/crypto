"""Check capture metadata and decode with the unchanged student's tools.decode."""
from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
import runpy

ROOT = Path('/work')
decode = runpy.run_path(str(ROOT / 'data/source/tools.py'))['decode']
expected = (ROOT / 'data/source/really_important_message.txt').read_text().splitlines()[0].strip()
manifest = {}
for name in ('cover', 'stego'):
    path = ROOT / f'data/{name}.pcapng'
    with (ROOT / f'outputs/{name}_udp.tsv').open() as stream:
        rows = list(csv.DictReader(stream, delimiter='\t'))
    target = [r for r in rows if r['udp.dstport'] == '3000']
    print(f'{name}: UDP packets={len(rows)}; to UDP/3000={len(target)}; source ports to 3000={len(set(r["udp.srcport"] for r in target))}; payload lengths to 3000={len(set(int(r["udp.length"])-8 for r in target))}')
    print('Destination port counts:', dict(Counter(r['udp.dstport'] for r in rows)))
    manifest[path.name] = {'bytes': path.stat().st_size, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'synthetic_pcap': False}
    if name == 'stego':
        blocks = 0
        chars = {}
        conflicts = 0
        ended = False
        client_ip = None
        for row in target:
            sport = int(row['udp.srcport'])
            size = int(row['udp.length']) - 8
            if sport == 40000 and size:
                assert not blocks, 'Unexpected repeated handshake'
                blocks = size
                client_ip = row['ip.src']
            elif sport == 40000 and not size:
                ended = True
                break
            else:
                assert blocks and row['ip.src'] == client_ip
                block = ((sport - 40000 - 1) % blocks) + 1
                position, value = decode(block, size)
                if position in chars and chars[position] != chr(value):
                    conflicts += 1
                chars[position] = chr(value)
        text = ''.join(chars[i] for i in sorted(chars))
        print(f'tools.decode: blocks={blocks}; recovered={len(text)} characters; exact_message_match={text == expected}; conflicts={conflicts}; end_marker={ended}')
        print('Decoded message:', text)
        assert ended and text == expected and not conflicts
(ROOT / 'data/manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
