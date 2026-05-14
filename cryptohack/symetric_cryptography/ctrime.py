from Crypto.Cipher import AES
from Crypto.Util import Counter
import os
import zlib
import string
import requests
from pprint import pprint

KEY = os.urandom(16)
FLAG = "crypto{bl0ck_c1ph3r5_4r3_f457_!}"
BASE = "https://aes.cryptohack.org/ctrime/"
ALPHABET = string.printable[:-6]

session = requests.Session()


def encrypt(plaintext):
    plaintext = bytes.fromhex(plaintext)

    iv = int.from_bytes(os.urandom(16), "big")
    cipher = AES.new(KEY, AES.MODE_CTR, counter=Counter.new(128, initial_value=iv))
    encrypted = cipher.encrypt(zlib.compress(plaintext + FLAG.encode()))

    return encrypted.hex()


def encrypt_web(plaintext):
    r = session.get(f"{BASE}/encrypt/{plaintext}")
    r.raise_for_status()
    jres = r.json()
    for key in jres.keys():
        return jres[key]


def main():
    payload = b"crypto{CRIME_"  # }
    ci = encrypt_web(payload.hex())
    mi = len(ci)
    print("Initial lenght:", mi)
    while payload[-1] != 125:
        for c in ALPHABET:
            ci = encrypt_web((payload+c.encode()).hex())
            print(c, len(ci))
            if len(ci) == mi:
                payload += c.encode()
                print("Current:", payload.decode())
                mi = len(ci)
                break
            if c == ALPHABET[-1]:
                payload += input(f"No match, make a guess: {payload.decode()}").encode()
                mi = len(ci)
                break
    print("Flag:", payload.decode())


if __name__ == "__main__":
    main()
