from pwn import *
from Crypto.Util.number import long_to_bytes
import json

HOST = "socket.cryptohack.org"
PORT = 13426

context.log_level = "info"
context.timeout = 10

def payload(d:dict):
    return json.dumps(d).encode()

def load_dict(s: str):
    return json.loads(s.strip().decode())

io = remote(host=HOST, port=PORT)

# ========================================

p = 0x1ed344181da88cae8dc37a08feae447ba3da7f788d271953299e5f093df7aaca987c9f653ed7e43bad576cc5d22290f61f32680736be4144642f8bea6f5bf55ef
q = 0xf69a20c0ed4465746e1bd047f57223dd1ed3fbc46938ca994cf2f849efbd5654c3e4fb29f6bf21dd6abb662e911487b0f9934039b5f20a23217c5f537adfaaf7
g = 2

Zq = Zmod(q)

# ========================================

d = io.recvline()
print(d.strip().decode())

d = io.recvline()
load1 = load_dict(d)
a1 = load1['a']
y1 = load1['y']
print(f"{load1=}")

payload1 = payload({
    "e": int(1),
    })
io.sendline(payload1)
d = io.recvline()
load2 = load_dict(d)
print(f"{load2=}")
z1 = load2['z']

d = io.recvline()
load3 = load_dict(d)
print(f"{load3=}")
a2 = load3['a2']
y2 = load3['y']


payload2 = payload({
    "e": int(0),
    })
io.sendline(payload2)
d = io.recvline()
load4 = load_dict(d)
print(f"{load4=}")
z2 = load4['z2']

w = z1 - z2
print(long_to_bytes(w))
#
# d = io.recvline()
# e = int(load_dict(d)['e'])
#
# z = int(Zq(r + ( e * w )))
# payload2 = payload({
#     "z": z,
#     })
# io.sendline(payload2)
# d = io.recvline()
# print(d)
