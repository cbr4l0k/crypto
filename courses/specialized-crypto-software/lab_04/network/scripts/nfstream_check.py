"""nDPI application classification, with raw flow counts and examples."""
import sys
from collections import Counter
from nfstream import NFStreamer
from importlib.metadata import version

print('NFStream:', version('nfstream'))
print('ndpiReader was not installed in the tool container; using NFStream with bundled nDPI.')

for name in sys.argv[1:]:
    print(f'\nFILE: {name}', flush=True)
    try:
        flows = list(NFStreamer(source=name, n_meters=1, n_dissections=20, statistical_analysis=True))
        print(f'Flows: {len(flows)}; packets: {sum(f.bidirectional_packets for f in flows)}')
        print('Application flow counts:', dict(Counter(f.application_name for f in flows)))
        print('Application packet counts:', dict(Counter({app:sum(f.bidirectional_packets for f in flows if f.application_name==app) for app in set(f.application_name for f in flows)})))
        for f in flows[:8]:
            print(f'{f.src_ip}:{f.src_port} -> {f.dst_ip}:{f.dst_port} protocol={f.protocol} packets={f.bidirectional_packets} application={f.application_name} guessed={f.application_is_guessed}')
        print('Covert-channel verdict: no dedicated covert-channel detection; application labels alone do not prove a secret.')
    except Exception as e:
        print(f'ERROR: {type(e).__name__}: {e}', flush=True)
        raise
