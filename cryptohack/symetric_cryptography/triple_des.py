from Crypto.Cipher import DES3
from Crypto.Util.Padding import pad
import requests
import os

IV = os.urandom(8)
FLAG = "crypto{bl0ck_c1ph3r5_4r3_f457_!}"
BASE = "https://aes.cryptohack.org/triple_des/"

def xor(a, b):
    return bytes(x ^ y for x, y in zip(a, b * (1 + len(a) // len(b))))

def encrypt(key, plaintext):
    try:
        key = bytes.fromhex(key)
        plaintext = bytes.fromhex(plaintext)
        plaintext = xor(plaintext, IV)

        cipher = DES3.new(key, DES3.MODE_ECB)
        ciphertext = cipher.encrypt(plaintext)
        ciphertext = xor(ciphertext, IV)

        return ciphertext.hex()

    except ValueError as e:
        return f"error: {str(e)}"

def encrypt_flag(key):

    return encrypt(key, pad(FLAG.encode(), 8).hex())

session = requests.Session()

def encrypt_flag_web(key):
    r = session.get(f"{BASE}/encrypt_flag/{key}")
    r.raise_for_status()
    jres =  r.json()
    for key in jres.keys():
        return jres[key]

def encrypt_web(key, plaintext):
    r = session.get(f"{BASE}/encrypt/{key}/{plaintext}")
    r.raise_for_status()
    jres =  r.json()
    for key in jres.keys():
        return jres[key]

if __name__ == "__main__":
    keya = "0" * 16
    keyb = "F" * 16
    key =  keya + keyb
    print(f"{key=}")

    c1 = encrypt_flag_web(key)
    print(f"{c1=}")

    flag = bytes.fromhex(encrypt_web(key,c1)).decode()
    print(f"{flag=}")
