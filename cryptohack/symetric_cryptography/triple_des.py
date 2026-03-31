from Crypto.Cipher import DES3
from Crypto.Util.Padding import pad
import os


IV = os.urandom(8)
FLAG = "crypto{bl0ck_c1ph3r5_4r3_f457_!}"


def xor(a, b):
    return bytes(x ^ y for x,y in zip(a, b * (1 + len(a) // len(b))))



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
        return "error: "+str(e)

def encrypt_flag(key):
    return encrypt(key, pad(FLAG.encode(), 8).hex())


if __name__ == "__main__":
    a = "deaddeaddeaddead"
    b = "addeaddeaddeadde"
    c = "deaddeaddeaddead"
    key = a + b + c
    plaintext = ("aa" * 8) + ("bb" * 8) + ("aa" * 8)

    print(key)
    print(plaintext)
    print(b"crypto{a".hex())
    print(a)

    enc = encrypt_flag(key)

    print(enc)
