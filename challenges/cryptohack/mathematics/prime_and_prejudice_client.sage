from pwn import *
from Crypto.Util.number import long_to_bytes
import json

HOST = "socket.cryptohack.org"
HOST = "localhost"
PORT = 13385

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


# ========================================


def generate_basis(n):
    basis = [True] * n
    for i in range(3, int(n**0.5)+1, 2):
        if basis[i]:
            basis[i*i::2*i] = [False]*((n-i*i-1)//(2*i)+1)
    return [2] + [i for i in range(3, n, 2) if basis[i]]

d = print_n_ret(io)
prime = int(random_prime(2^605) * 67 )
payload1 = payload({
    "prime":prime,
    "base":int( 67 )
})
io.sendline(payload1)
d = print_n_ret(io)
