from Crypto.Util.number import bytes_to_long
from random import randrange
from ecdsa.ecdsa import Public_key, Private_key, Signature, generator_192
from Crypto.Util.number import inverse


from pwn import *
import json

g = generator_192

HOST = "socket.cryptohack.org"
PORT = 13381

context.log_level = "info"
context.timeout = 13


def sha1(data):
    sha1_hash = hashlib.sha1()
    sha1_hash.update(data)
    return sha1_hash.digest()

def payload(d:dict):
    return json.dumps(d).encode()


def main():
    p = int(generator_192.curve().p())
    p = int(generator_192.order())

    io = remote(host=HOST, port=PORT)
    d = io.recvline()
    print(d.strip().decode())

    payload1 = payload({
        "option":"sign_time",
        })
    io.sendline(payload1)

    d = io.recvline()
    signature = json.loads(d.strip().decode())

    msg = signature['msg']
    s = bytes_to_long(bytes.fromhex(signature['s'][2:]))
    r = bytes_to_long(bytes.fromhex(signature['r'][2:]))

    print(signature)
    print(f"({len(msg)}) {msg}")
    print(f"{s=}")
    print(f"{r=}")

    # Bruteforce d_B with all the possible k
    z = bytes_to_long(sha1(msg.encode()))
    print(f"{z=}")
    r_inv = inverse(r, p)


    limit = int(msg.split(":")[-1])

    for k in range(1, limit+1):
        d = (r_inv * ((k*s % p) - z % p)) % p
        fake = payload(sign_result(d,k))
        io.sendline(fake)
        m = io.recvline()
        if b"flag" in m:
            print(json.loads(m.strip().decode())["flag"])
            break

def sign_result(d, k):
    pubkey = Public_key(g, g * d)
    privkey = Private_key(pubkey, d)
    msg = "unlock"
    z = sha1(msg.encode())
    sig = privkey.sign(bytes_to_long(z), k)
    return {"option":"verify", "msg": msg, "r": hex(sig.r), "s": hex(sig.s)}




def test():
    msg = "mango"
    p = generator_192.curve().p()
    k_options = [inverse(i,p) for i in range(2,60)]
    print(k_options)


if __name__ == "__main__":
    main()
