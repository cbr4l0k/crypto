from Crypto.Util.number import bytes_to_long
from hashlib import sha512
from pwn import *
import json

HOST = "socket.cryptohack.org"
# HOST = "localhost"
PORT = 13428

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

# Diffie-Hellman group (512 bits)
# p = 2*q + 1 where p,q are both prime, and 2 modulo p generates a group of order q
p = 0x1ed344181da88cae8dc37a08feae447ba3da7f788d271953299e5f093df7aaca987c9f653ed7e43bad576cc5d22290f61f32680736be4144642f8bea6f5bf55ef
q = 0xf69a20c0ed4465746e1bd047f57223dd1ed3fbc46938ca994cf2f849efbd5654c3e4fb29f6bf21dd6abb662e911487b0f9934039b5f20a23217c5f537adfaaf7
g = 2

# w,y for the relation `g^w = y mod P` we want to prove knowledge of
# w = random.randint(0,q)
# y = pow(g,w,P)
w = 0xdb968f9220c879b58b71c0b70d54ef73d31b1627868921dfc25f68b0b9495628b5a0ea35a80d6fd4f2f0e452116e125dc5e44508b1aaec89891dddf9a677ddc0
y = 0x1a1b551084ac43cc3ae2de2f89c6598a081f220010180e07eb62d0dee9c7502c1401d903018d9d7b06bff2d395c46795aa7cd8765df5ebe7414b072c8289170f0


Zp = Zmod(p)
Zq = Zmod(q)
# ========================================

d = print_n_ret(io)
d = print_n_ret(io)

load1 = load_dict(d)

get_y = load1['y']

# Challenge
r = Zq.random_element()
a = power_mod(g, r, p)

e = bytes_to_long(sha512(str(a).encode()).digest()) % 2**511

z = Zq(r + (w*e))

payload1 = payload({
    "a": int(a),
    "z": int(z),
    })
io.sendline(payload1)

d = print_n_ret(io)
