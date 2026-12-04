"""Apply stego-lsb's extractor to the PCM low bytes, then check the plugin header."""
import hashlib
import wave
from importlib.metadata import version
from pathlib import Path

from stego_lsb.bit_manipulation import lsb_deinterleave_bytes

ROOT = Path(__file__).resolve().parents[1]
EXPECTED = "fc2ccb7861aed56e4a67db0843106c21692d90403d41d2619ea6e29d8ed3f844"
print("stego-lsb", version("stego-lsb"), "library API; little-endian PCM low-byte adapter")
for stem in ["sample-12s", "sample-12s_hidden"]:
    with wave.open(str(ROOT / "data" / f"{stem}.wav"), "rb") as wav:
        assert wav.getsampwidth() == 2
        frames = wav.readframes(wav.getnframes())
        capacity = wav.getnframes() * wav.getnchannels() // 8 - 4
    # This version's WAV CLI picks the second byte; the plugin uses the first.
    raw = lsb_deinterleave_bytes(frames[::2], 140004 * 8, 1)
    (ROOT / "outputs" / f"{stem}_stegolsb.bin").write_bytes(raw)
    length = int.from_bytes(raw[:4], "little")
    print(f"{stem}.wav: stored length={length}, capacity={capacity}")
    if length > capacity or length > len(raw) - 4:
        print("  Invalid plugin length; not detected.")
        continue
    payload = raw[4:4 + length]
    digest = hashlib.sha256(payload).hexdigest()
    print(f"  Extracted payload bytes={len(payload)}, SHA-256={digest}")
    print(f"  Matches project payload: {digest == EXPECTED}")
