from Crypto.Util.number import long_to_bytes
import hashlib


matching = 'adced6'

inp = 1

print(bytes.fromhex(f"{inp:02x}"))

while True:
    collision = long_to_bytes(inp)
    if hashlib.sha256(collision).hexdigest()[:6] == matching:
        break
    inp += 1

print(hex(inp))
