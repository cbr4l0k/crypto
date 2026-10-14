import requests
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad
from time import sleep
from functools import cache


BASE = "https://aes.cryptohack.org/ecb_oracle/encrypt/"
DICTIONARY = "abcdefghijklmnopqrstuvwxyz0123456789_{}"
KEY = bytearray(16)
FLAG = "crypto{just_4_f4k3_flag}"

cipher = AES.new(KEY, AES.MODE_ECB)

def text2hex(text: str) -> str:
    return text.encode('utf-8').hex()

NUM_DICT = [
    int(text2hex(i),16) for i in DICTIONARY
]

@cache
def encrypt(plaintext:str) -> str:
    """
    plaintext: Hex Input Only (oct: 101023ff325410)
    """
    plaintext = bytes.fromhex(plaintext)

    padded = pad(plaintext + FLAG.encode(), 16)
    try:
        encrypted = cipher.encrypt(padded)
    except ValueError as e:
        return {"error": str(e)}

    return encrypted.hex()

session = requests.Session()

@cache
def encrypt_web(end: str) -> str:
    r = session.get(f"{BASE}{end}")
    r.raise_for_status()
    return r.json()["ciphertext"]

def main() -> None:
    flag = b"rypto{p3n6u1n5_h473_3cb}"
    if len(flag) < 15:
        while True:
            i = 16
            cipher_size = len(encrypt(('10' * i )))
            cur_size = cipher_size
            while cipher_size == cur_size:
                i += 1
                data = encrypt('10' * i)
                cur_size = len(data)
                if cur_size > cipher_size :
                    assert(data[0:32] == data[-32::])
                    for c in NUM_DICT:
                        test = c.to_bytes(1, "big")
                        payload = ( test + flag + bytes([15 - len(flag) % 16]) * i ).hex()
                        data = encrypt(payload)
                        print(data)
                        if data[0:32] == data[-32::]:
                            flag = test + flag
                            break

    while not flag.decode().startswith("crypto"):
        print("Second part")
        i = 16
        cipher_size = len(encrypt_web(('10' * i )))
        cur_size = cipher_size
        while cipher_size == cur_size:
            i += 1
            data = encrypt_web('10' * i)
            cur_size = len(data)
            if cur_size > cipher_size :
                assert(data[0:32] == data[-32::])
                for c in NUM_DICT:
                    test = c.to_bytes(1, "big")
                    print(f"{test}", end=", ")
                    payload = ( test + flag + bytes([15 - len(flag) % 16]) * i ).hex()
                    data = encrypt_web(payload)
                    if data[0:32] == data[-32*2:-32:]:
                        flag = test + flag
                        print("\n",flag)
                        break





if __name__ == "__main__":
    main()
