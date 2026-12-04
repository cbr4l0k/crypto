"""Run upstream Kitsune on cover-first traffic; calibrate without stego labels."""
import argparse
import csv
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import sys
import time

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from scapy.all import PcapReader, PcapWriter, UDP

ROOT = Path('/work')
FM_GRACE = 100
AD_GRACE = 1000
# Upstream uses <= during training, so the total is FM + AD + 1.
TRAIN_PACKETS = FM_GRACE + AD_GRACE + 1
REVISION = '7c8ea51e89268d9a20399dca4bf32d663e638eb4'


def summarize(rows, name):
    calibration = [r['rmse'] for r in rows if r['phase'] == 'cover_holdout']
    threshold = max(calibration)
    result = {'threshold': threshold, 'threshold_method': 'max held-out cover RMSE; strict >',
              'training_packets': TRAIN_PACKETS, 'captures': {}}
    print(f'\n{name}: FM={FM_GRACE}; AD={AD_GRACE}; training packets={TRAIN_PACKETS}')
    print(f'{name}: threshold=max(held-out cover RMSE)={threshold:.12g}; alarm if RMSE > threshold')
    for phase in ['cover_holdout', 'stego']:
        scores = np.array([r['rmse'] for r in rows if r['phase'] == phase])
        flagged = int((scores > threshold).sum())
        result['captures'][phase] = {'packets': len(scores), 'flagged': flagged,
                                     'percent': 100 * flagged / len(scores),
                                     'min': float(scores.min()), 'mean': float(scores.mean()),
                                     'max': float(scores.max())}
        print(f'{name} {phase}: flagged={flagged}/{len(scores)} ({100 * flagged / len(scores):.4f}%); '
              f'RMSE min/mean/max={scores.min():.6g}/{scores.mean():.6g}/{scores.max():.6g}')
    print('Cover is threshold-calibration data, not an independent false-positive test; 0% is by construction.')
    return result


def save_rows(rows, path):
    with path.open('w') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def plot_scores(rows, threshold, path, title):
    # One shared RMSE axis, with indexed packets and explicit phase labels.
    fig, ax = plt.subplots(figsize=(11, 4.8), layout='constrained', facecolor='#fcfcfb')
    ax.set_facecolor('#fcfcfb')
    for phase, label, color, style in [
        ('cover_train', 'Cover training (API placeholder 0)', '#898781', ':'),
        ('cover_holdout', 'Cover calibration', '#2a78d6', '-'),
        ('stego', 'Stego test', '#eb6834', '-.')]:
        subset = [r for r in rows if r['phase'] == phase]
        ax.plot([r['index'] for r in subset], [r['rmse'] for r in subset],
                color=color, linestyle=style, linewidth=1.5, label=label)
    ax.axhline(threshold, color='#52514e', linestyle='--', linewidth=1.2,
               label=f'Cover-only threshold: {threshold:.3g}')
    ax.axvline(TRAIN_PACKETS + .5, color='#c3c2b7', linewidth=.8)
    cover_end = max(r['index'] for r in rows if r['capture'] == 'cover')
    ax.axvline(cover_end + .5, color='#c3c2b7', linewidth=.8)
    ax.text((TRAIN_PACKETS + cover_end) / 2, .96, 'Cover calibration',
            transform=ax.get_xaxis_transform(), ha='center', va='top', color='#0b0b0b')
    ax.text((cover_end + rows[-1]['index']) / 2, .96, 'Stego test',
            transform=ax.get_xaxis_transform(), ha='center', va='top', color='#0b0b0b')
    ax.set(title=title, xlabel='Packet index in cover-first analysis stream (1-based)',
           ylabel='Reconstruction error (RMSE)')
    ax.set_ylim(bottom=0)
    ax.grid(axis='y', color='#e1e0d9', linewidth=.6)
    ax.set_axisbelow(True)
    ax.spines[['top', 'right']].set_visible(False)
    ax.spines[['left', 'bottom']].set_color('#c3c2b7')
    ax.tick_params(colors='#52514e')
    ax.legend(loc='upper left', bbox_to_anchor=(0, -.16), ncol=2, frameon=False)
    fig.savefig(path, dpi=160)
    plt.close(fig)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, required=True)
    args = parser.parse_args()
    # The explicitly requested upstream implementation, never a downloaded cwd.
    sys.path.insert(0, str(args.source.resolve()))
    from Kitsune import Kitsune
    from KitNET.KitNET import KitNET

    started = time.monotonic()
    captures = {}
    hashes = {}
    for name in ['cover', 'stego']:
        path = ROOT / f'data/{name}.pcapng'
        hashes[name] = hashlib.sha256(path.read_bytes()).hexdigest()
        with PcapReader(str(path)) as reader:
            captures[name] = list(reader)
    cover, stego = captures['cover'], captures['stego']
    assert len(cover) > TRAIN_PACKETS + 100
    assert all(a.time <= b.time for packets in captures.values() for a, b in zip(packets, packets[1:]))
    # The stego session was captured earlier. Shift only timestamps, not bytes.
    shift = cover[-1].time + Decimal('0.001') - stego[0].time
    combined = ROOT / 'outputs/kitsune_cover_then_stego.pcap'
    with PcapWriter(str(combined), sync=True, nano=True) as writer:
        for packet in cover:
            writer.write(packet)
        for packet in stego:
            packet = packet.copy()
            packet.time += shift
            writer.write(packet)
    print(f'Upstream revision: {REVISION}')
    print(f'Original captures: cover={len(cover)}; stego={len(stego)}; no replays, no recapture')
    print(f'Analysis PCAP: all cover then all stego; stego timestamp shift={shift}s; gap=0.001s')
    print('Bytes, addresses and relative timing within each capture are unchanged.')
    print('Training scores returned by process() are zero placeholders, NOT measured anomaly RMSE.')
    model = Kitsune(str(combined), float('inf'), 10, FM_GRACE, AD_GRACE)
    rows = []
    for i in range(len(cover) + len(stego)):
        score = float(model.proc_next_packet())
        assert score >= 0 and np.isfinite(score), (i, score)
        phase = 'cover_train' if i < TRAIN_PACKETS else ('cover_holdout' if i < len(cover) else 'stego')
        assert model.AnomDetector.n_trained == min(i + 1, TRAIN_PACKETS)
        rows.append({'index': i + 1, 'capture': 'cover' if i < len(cover) else 'stego',
                     'source_index': i + 1 if i < len(cover) else i + 1 - len(cover),
                     'phase': phase, 'rmse': score})
    assert model.proc_next_packet() == -1
    assert model.AnomDetector.n_executed == len(cover) + len(stego) - TRAIN_PACKETS
    result = summarize(rows, 'Kitsune')
    result.update({'features': model.FE.get_num_features(),
                   'ensemble_autoencoders': len(model.AnomDetector.ensembleLayer),
                   'executed_packets': model.AnomDetector.n_executed})
    save_rows(rows, ROOT / 'outputs/kitsune_scores.csv')
    plot_scores(rows, result['threshold'], ROOT / 'outputs/kitsune_rmse.png',
                'Kitsune: clean-only training, then cover and stego scoring')

    results = {'revision': REVISION, 'hashes': hashes, 'FM_grace': FM_GRACE, 'AD_grace': AD_GRACE,
               'cover_packets': len(cover), 'stego_packets': len(stego),
               'stego_timestamp_shift_seconds': str(shift), 'kitsune': result}
    # Any missed stego packets trigger the requested channel-aware backup.
    if result['captures']['stego']['flagged'] < len(stego):
        print('\nKitsune missed some/all stego packets; trying the same upstream KitNET engine on UDP source-port + frame-length.')
        backup = KitNET(2, 2, FM_GRACE, AD_GRACE)
        backup_rows = []
        for name in ['cover', 'stego']:
            udp_packets = [(i, p) for i, p in enumerate(captures[name], 1) if UDP in p]
            for source_index, packet in udp_packets:
                i = len(backup_rows)
                if name == 'stego':
                    assert backup.n_trained == TRAIN_PACKETS
                score = float(backup.process(np.array([packet[UDP].sport, len(packet)], dtype=float)))
                assert score >= 0 and np.isfinite(score)
                phase = 'cover_train' if i < TRAIN_PACKETS else ('cover_holdout' if name == 'cover' else 'stego')
                backup_rows.append({'index': i + 1, 'capture': name, 'source_index': source_index,
                                    'phase': phase, 'rmse': score})
        assert backup.n_trained == TRAIN_PACKETS
        backup_result = summarize(backup_rows, 'KitNET UDP adapter')
        backup_result['features'] = ['udp_source_port', 'frame_length']
        results['kitnet_backup'] = backup_result
        save_rows(backup_rows, ROOT / 'outputs/kitnet_scores.csv')
        plot_scores(backup_rows, backup_result['threshold'], ROOT / 'outputs/kitnet_rmse.png',
                    'KitNET backup: UDP source-port and frame-length only')
    results['elapsed_seconds'] = time.monotonic() - started
    (ROOT / 'outputs/kitsune_results.json').write_text(json.dumps(results, indent=2) + '\n')
    print(f'Elapsed analysis seconds: {results["elapsed_seconds"]:.3f}')
    print('These two sessions differ in hosts, services and timing; alarms cannot establish steganography or generalization.')


if __name__ == '__main__':
    main()
