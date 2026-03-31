from Crypto.Cipher import AES
import requests
import os


BASE = "https://aes.cryptohack.org/ecbcbcwtf/"
FAKE_KEY = bytes(16)
FAKE_FLAG = "crypto{k3y5__r__n07__p455w0rdz?}"

def decrypt(ciphertext):
    ciphertext = bytes.fromhex(ciphertext)

    cipher = AES.new(FAKE_KEY, AES.MODE_ECB)
    try:
        decrypted = cipher.decrypt(ciphertext)
    except ValueError as e:
        return str(e)

    return decrypted.hex()


def encrypt_flag():
    iv = os.urandom(16)

    cipher = AES.new(FAKE_KEY, AES.MODE_CBC, iv)
    encrypted = cipher.encrypt(FAKE_FLAG.encode())
    ciphertext = iv.hex() + encrypted.hex()

    return ciphertext

session = requests.Session()

def encrypt_flag_web() -> str:
    r = session.get(f"{BASE}/encrypt_flag")
    r.raise_for_status()
    return r.json()["ciphertext"]

def decrypt_web(ciphertext:str) -> str:
    r = session.get(f"{BASE}/decrypt/{ciphertext}/")
    r.raise_for_status()
    return r.json()["plaintext"]

def xor_string(bytes_a, bytes_b):
    return bytes(x ^ y for x, y in zip(bytes.fromhex(bytes_a), bytes.fromhex(bytes_b))).hex()

flag = encrypt_flag_web()
iv, c1, c2 = (flag[32*i:32*(i+1)] for i in range(len(flag)//32))
b1 = xor_string(decrypt_web(c1), iv)
b2 = xor_string(decrypt_web(c2), c1)

message = bytes.fromhex(b1+b2).decode('utf-8', errors='replace')
print(message)
