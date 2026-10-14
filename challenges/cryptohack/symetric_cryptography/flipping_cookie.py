from Crypto.Cipher import AES
import requests
import os
from Crypto.Util.Padding import pad, unpad
from datetime import datetime, timedelta

chunks = lambda s: [s[i : i + 32] for i in range(0, len(s), 32)]

KEY = bytes(16)
FLAG = "crypto{k3y5__r__n07__p455w0rdz?}"
BASE = "https://aes.cryptohack.org/flipping_cookie"

session = requests.Session()

def check_admin_web(cookie:str, iv:str) -> str:
    r = session.get(f"{BASE}/{cookie}/{iv}/")
    r.raise_for_status()
    return r.json()["ciphertext"]

def get_cookie_web() -> str:
    r = session.get(f"{BASE}/get_cookie/")
    r.raise_for_status()
    return r.json()["cookie"]

def check_admin(cookie, iv):
    try:
        cookie = bytes.fromhex(cookie)
    except ValueError as e:
        print(f"{cookie}: {e}")
    iv = bytes.fromhex(iv)

    try:
        cipher = AES.new(KEY, AES.MODE_CBC, iv)
        decrypted = cipher.decrypt(cookie)
        unpadded = unpad(decrypted, 16)
        print(unpadded)
    except ValueError as e:
        return {"error": str(e)}

    if b"admin=True" in unpadded.split(b";"):
        return {"flag": FLAG}
    else:
        return {"error": "Only admin can read the flag"}


def get_cookie():
    expires_at = (datetime.today() + timedelta(days=1)).strftime("%s")
    cookie = f"admin=False;expiry={expires_at}".encode()

    iv = os.urandom(16)
    padded = pad(cookie, 16)
    cipher = AES.new(KEY, AES.MODE_CBC, iv)
    encrypted = cipher.encrypt(padded)
    ciphertext = iv.hex() + encrypted.hex()

    return ciphertext


C = get_cookie_web()

iv, c2, c3 = [C[i * 32 : (i + 1) * 32] for i in range(len(C) // 32)]

iv_b = bytes.fromhex(iv)
c2_b = bytes.fromhex(c2)
c3_b = bytes.fromhex(c3)

print(f"{iv=}")
print(f"{c2=}")
print(f"{c3=}")

print("=" * 37)

cipher = AES.new(KEY, AES.MODE_ECB)

b2 = cipher.decrypt(bytes.fromhex(c2))
print(b2.hex(), iv, sep=" ⊕ ", end=" = ")
print("".join([chr(x ^ y) for x, y in zip(bytes.fromhex(iv), b2)]))

print("=" * 37)

original = b'admin=False;expi'
tttarget = b';admin=True;expi'

diff = [o ^ t for o,t in zip(original, tttarget)]

poison_iv = "".join([f"{x^y:02x}" for x,y in zip(iv_b, diff)])
print(b2.hex(), poison_iv, sep=" ⊕ ", end=" = ")

print("".join([chr(x ^ y) for x, y in zip(bytes.fromhex(poison_iv), b2)]))

print("=" * 37)

poison = poison_iv + c2 + c3
print(poison)

final = check_admin_web(poison, iv)
print(final)
