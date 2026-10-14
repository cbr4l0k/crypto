from Crypto.Cipher import AES
import requests
import os

chunks = lambda s: [s[i : i + 32] for i in range(0, len(s), 32)]

BASE = "https://aes.cryptohack.org/symmetry"
FLAG = "crypto{k3y5__r__n07__p455w0rdz?asdf}"
DICTIONARY = "!-abcdefghijklmnopqrstuvwxyz0123456789_{}?"
KEY = bytes(16)

def encrypt_flag_web():
	response=requests.get(f"{BASE}/encrypt_flag")
	return response.json()['ciphertext']

def encrypt_web(plaintext, iv):
    response=requests.get(f"{BASE}/encrypt/{plaintext}/{iv}")
    jres =  response.json()
    if 'ciphertext' in jres.keys():
        return jres['ciphertext']
    else:
        return jres['error']


def encrypt(plaintext, iv):
    plaintext = bytes.fromhex(plaintext)
    iv = bytes.fromhex(iv)
    if len(iv) != 16:
        return "IV length must be 16"
    cipher = AES.new(KEY, AES.MODE_OFB, iv)
    encrypted = cipher.encrypt(plaintext)
    ciphertext = encrypted.hex()

    return ciphertext


def encrypt_flag():
    iv = os.urandom(16)

    cipher = AES.new(KEY, AES.MODE_OFB, iv)
    encrypted = cipher.encrypt(FLAG.encode())
    ciphertext = iv.hex() + encrypted.hex()

    return ciphertext

def oracle(encryption_fun,target:str,iv:str):
    answer = "".join([f"{ord(l):02x}" for l in "crypto{0fb_15_5ymm37r1c4l_"])
    while len(answer) < len(target):
        print("Trying: ", end="", flush=True)
        for l in DICTIONARY:
            print(f"{l}", end=", ", flush=True)
            test_encryption = encryption_fun(f"{answer}{ord(l):02x}", iv)
            if target.startswith(test_encryption):
                answer += f"{ord(l):02x}"

                print("\r\033[K", end="")
                print(f"{len(target)//2 - len(answer)//2:02}", bytes.fromhex(answer).decode('utf-8'))
                break
    return bytes.fromhex(answer).decode('utf-8')




encrypted_flag = encrypt_flag_web()
iv, target = encrypted_flag[:32], encrypted_flag[32:]



print("Ask for the flag:")
print(f"First block is the IV: {iv}")
print(f"The actual encrypted flag-chuncks: {target}")
print("="*50)

cipher = AES.new(KEY, AES.MODE_OFB, bytes.fromhex(iv))
test = FLAG[:2]

print(oracle(encrypt_web, target, iv))
