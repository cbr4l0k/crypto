import fastecdsa
from fastecdsa.point import Point
from fastecdsa.curve import P256

from pwn import *
import json

HOST = "socket.cryptohack.org"
PORT = 13382
G = Point(0x3B827FF5E8EA151E6E51F8D0ABF08D90F571914A595891F9998A5BD49DFA3531, 0xAB61705C502CA0F7AA127DEC096B2BBDC9BD3B4281808B3740C320810888592A, curve=P256)

context.log_level = "info"
context.timeout = 10

def payload(d:dict):
    return json.dumps(d).encode()

io = remote(host=HOST, port=PORT)


d = io.recvline()
print(d.strip().decode())

payload1 = payload({
    'private_key': 115792089210356248762697446949407573529996955224135760342422259061068512044370,
    'host': "www.bing.com",
    "curve": "secp256r1",
    "generator": [G.x, G.y],
    })
io.sendline(payload1)

d = io.recvline()
print(d.strip().decode())
