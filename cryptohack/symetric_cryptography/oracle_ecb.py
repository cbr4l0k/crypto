import requests
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad
from time import sleep
from functools import cache


BASE = "https://aes.cryptohack.org/ecb_oracle/encrypt/"
DICTIONARY = "abcdefghijklmnopqrstuvwxyz0123456789_{}"
KEY = bytearray(16)
FLAG = "crypto{just_4_f4k3_flag}"
N = 32

cipher = AES.new(KEY, AES.MODE_ECB)

@cache
def encrypt(plaintext:str):
    """
    plaintext: Hex Input Only (oct: 101023ff325410)
    """
    plaintext = bytes.fromhex(plaintext)

    padded = pad(plaintext + FLAG.encode(), 16)
    print(padded)
    try:
        encrypted = cipher.encrypt(padded)
    except ValueError as e:
        return {"error": str(e)}

    return encrypted.hex()


@cache
def encrypt_web(end: str) -> str:
    session = requests.Session()
    r = session.get(f"{BASE}{end}")
    r.raise_for_status()
    return r.json()["ciphertext"]

def initia_pad():
    starter = ""
    target = encrypt(starter)

    while target[:32] != target[-32:]:
        starter += "10"
        target = encrypt(starter)

    return starter

starter = initia_pad()

def my_pad(text:str):
    l =  16 - len(text) % 16
    return "".join([format(ord(t), "x") for t in list(text)]) + (f"{l:02x}" * l)

s = encrypt(starter)
print(*[s[i:i+N] for i in range(0, len(s), N)])

starter = initia_pad()

flag = "}"

mp = my_pad(flag)
print(cipher.encrypt(bytes.fromhex(mp)))
print(cipher.encrypt(bytes.fromhex(mp)))
s = encrypt(mp + starter)
print(*[s[i:i+N] for i in range(0, len(s), N)])


flag = ""
