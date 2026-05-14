from Crypto.Util.number import bytes_to_long, long_to_bytes
from hashlib import sha512
from pwn import *
import json

HOST = "socket.cryptohack.org"
# HOST = "localhost"
PORT = 13429

context.log_level = "warning"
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

N = 63506177426384102189597350894327047299059434133653566917776601666605133716653510828029111986956978773016660313963972378811186153674164948861199369871734498221215139927864142313488277305751745855210473314367642273303159704466900274761354992859789827863358153922459760984397971477173435625199596782211170294424560686178858124003120741008270927463303483018910205943877584647744143454984243979284973117132536957364157878132874844783228762221620863204335896952103079109039534346621267709606103312376393511653638269034043434410564414042523141936372609708140474052147124354400977541403247799192906955295291389109531010594317

FLAG = b"crypto{???????????????????}"

g = 2

k1 = 512
k2 = 128
S = 2**k1
R = 2**(2*k2+k1)

padded_flag = FLAG + os.urandom(S.bit_length() // 8 - len(FLAG) - 2)
flag = bytes_to_long(padded_flag)

Zn = Zmod(N)
# ========================================

y = [0,0]
a = [0,0]
z = [0,0]
r = [0,0]


e = power(10,240)
d = print_n_ret(io)
d = print_n_ret(io)

load1 = load_dict(d)
payload1 = payload({
    "e": int(e),
    })
io.sendline(payload1)

d = print_n_ret(io)
load2 = load_dict(d)

z = load2['z']

flag_num = int(str(z).split("0"*4)[0])
print(long_to_bytes(flag_num))
