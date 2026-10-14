from pwn import *
from Crypto.Util.number import long_to_bytes
import json

HOST = "socket.cryptohack.org"
# HOST = "localhost"
PORT = 13427

context.log_level = "info"
context.timeout = 10

def payload(d:dict):
    return json.dumps(d).encode()

def print_n_ret(io):
    d = io.recvline()
    print(d.strip().decode())
    return d


def load_dict(s):
    d = json.loads(s.strip().decode())
    return d

io = remote(host=HOST, port=PORT)

# ========================================

p = 0x1ed344181da88cae8dc37a08feae447ba3da7f788d271953299e5f093df7aaca987c9f653ed7e43bad576cc5d22290f61f32680736be4144642f8bea6f5bf55ef
q = 0xf69a20c0ed4465746e1bd047f57223dd1ed3fbc46938ca994cf2f849efbd5654c3e4fb29f6bf21dd6abb662e911487b0f9934039b5f20a23217c5f537adfaaf7
g = 2

Zp = Zmod(p)
Zq = Zmod(q)


# ========================================

d = print_n_ret(io)
d = print_n_ret(io)

load1 = load_dict(d)

e = load1['e']
y = load1['y']

ye = power_mod(y,e,p)
z = Zq.random_element()
a = Zp(power_mod(g,z,p) * power_mod(ye,-1,p))

payload1 = payload({
    "a": int(a),
    "z": int(z),
    })
io.sendline(payload1)

d = print_n_ret(io)
