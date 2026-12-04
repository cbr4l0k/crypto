"""Sanity checks on the saved run. Does not recapture or change test data."""
import ast
from collections import Counter
import csv
from decimal import Decimal
import hashlib
import json
from pathlib import Path

import numpy as np
from scapy.all import IP, UDP, PcapReader

ROOT = Path('/work')
for script in (ROOT / 'scripts').glob('*.py'):
    ast.parse(script.read_text(), filename=str(script))
print('PASS: all Python scripts parse')
manifest = json.loads((ROOT / 'data/manifest.json').read_text())
for name in ['cover', 'stego']:
    path = ROOT / f'data/{name}.pcapng'
    assert path.stat().st_size == manifest[path.name]['bytes'] < 10_000_000
    assert hashlib.sha256(path.read_bytes()).hexdigest() == manifest[path.name]['sha256']
    with (ROOT / f'outputs/{name}_udp.tsv').open() as stream:
        rows = list(csv.DictReader(stream, delimiter='\t'))
    with PcapReader(str(path)) as stream:
        packets = [p for p in stream if IP in p and UDP in p]
    assert len(rows) == len(packets)
    for row, packet in zip(rows, packets):
        assert (row['ip.src'], row['ip.dst'], int(row['udp.srcport']), int(row['udp.dstport']), int(row['udp.length'])) == (packet[IP].src, packet[IP].dst, packet[UDP].sport, packet[UDP].dport, packet[UDP].len)
    print(f'PASS: {name} hash, <10MB size and all {len(rows)} tshark UDP rows independently match Scapy')
    events = [json.loads(line) for line in (ROOT / f'outputs/suricata_{name}/eve.json').read_text().splitlines()]
    alerts = [e for e in events if e['event_type'] == 'alert']
    fast = (ROOT / f'outputs/suricata_{name}/fast.log').read_text().splitlines()
    assert len(alerts) == len(fast)
    assert (not alerts) if name == 'cover' else {1000001, 1000002, 1000003} <= {a['alert']['signature_id'] for a in alerts}
    print(f'PASS: {name} Suricata EVE/fast.log agree, alerts={len(alerts)}')
results = json.loads((ROOT / 'outputs/kitsune_results.json').read_text())
with (ROOT / 'outputs/kitsune_scores.csv').open() as stream:
    scores = list(csv.DictReader(stream))
training = results['kitsune']['training_packets']
assert training == results['FM_grace'] + results['AD_grace'] + 1
assert len(scores) == results['cover_packets'] + results['stego_packets']
for i, row in enumerate(scores, 1):
    assert int(row['index']) == i
    expected_capture = 'cover' if i <= results['cover_packets'] else 'stego'
    expected_phase = 'cover_train' if i <= training else ('cover_holdout' if expected_capture == 'cover' else 'stego')
    assert row['capture'] == expected_capture and row['phase'] == expected_phase
    assert int(row['source_index']) == (i if expected_capture == 'cover' else i - results['cover_packets'])
    assert np.isfinite(float(row['rmse'])) and float(row['rmse']) >= 0
    if expected_phase == 'cover_train':
        assert float(row['rmse']) == 0
threshold = max(float(r['rmse']) for r in scores if r['phase'] == 'cover_holdout')
assert threshold == results['kitsune']['threshold']
for phase in ['cover_holdout', 'stego']:
    values = np.array([float(r['rmse']) for r in scores if r['phase'] == phase])
    recorded = results['kitsune']['captures'][phase]
    assert len(values) == recorded['packets']
    assert int((values > threshold).sum()) == recorded['flagged']
    assert recorded['percent'] == 100 * recorded['flagged'] / len(values)
    assert np.allclose([values.min(), values.mean(), values.max()], [recorded['min'], recorded['mean'], recorded['max']])
print('PASS: clean-only train/calibration/stego phases and cover-only threshold reproduce all alarm counts')
with PcapReader(str(ROOT / 'outputs/kitsune_cover_then_stego.pcap')) as stream:
    combined = list(stream)
assert len(combined) == len(scores)
assert all(a.time <= b.time for a, b in zip(combined, combined[1:]))
for name in ['cover', 'stego']:
    with PcapReader(str(ROOT / f'data/{name}.pcapng')) as stream:
        original = list(stream)
    offset = 0 if name == 'cover' else results['cover_packets']
    assert len(original) == results[f'{name}_packets']
    assert results['hashes'][name] == manifest[f'{name}.pcapng']['sha256']
    shift = Decimal(0) if name == 'cover' else Decimal(results['stego_timestamp_shift_seconds'])
    for packet, derived in zip(original, combined[offset:]):
        assert bytes(packet) == bytes(derived)
        assert abs(derived.time - packet.time - shift) <= Decimal('0.000000001')
assert (ROOT / 'outputs/kitsune_rmse.png').read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
print('PASS: every combined-PCAP packet byte matches original evidence; only documented timestamp shift; PNG present')
decode_log = (ROOT / 'outputs/decode.txt').read_text()
assert 'recovered=754 characters; exact_message_match=True; conflicts=0; end_marker=True' in decode_log
print('PASS: unchanged student decoder recovered the complete message')
assert not list((ROOT / 'data').glob('*synthetic*'))
assert not any((ROOT / f'outputs/{name}.txt').exists() for name in ['tcpdump', 'scapy', 'prepare'])
print('PASS: obsolete synthetic results removed')
