from Crypto.Cipher import AES
from Crypto.Util.strxor import strxor
import requests
import os

chunks = lambda s: [s[i : i + 32] for i in range(0, len(s), 32)]

BASE = "https://aes.cryptohack.org/lazy_cbc"
FLAG = "crypto{k3y5__r__n07__p455w0rdz?asdf}"
KEY = os.urandom(16)

def encrypt_web(plaintext):
    response=requests.get(f"{BASE}/encrypt/{plaintext}")
    jres =  response.json()
    for key in jres.keys():
        return jres[key]


def encrypt(plaintext):
    plaintext = bytes.fromhex(plaintext)
    if len(plaintext) % 16 != 0:
        return "Data length must be multiple of 16"

    cipher = AES.new(KEY, AES.MODE_CBC, KEY)
    encrypted = cipher.encrypt(plaintext)

    return encrypted.hex()

def get_flag_web(key):
    response=requests.get(f"{BASE}/get_flag/{key}")
    jres =  response.json()
    for key in jres.keys():
        return jres[key]

def get_flag(key):
    key = bytes.fromhex(key)

    if key == KEY:
        return  FLAG.encode().hex()
    else:
        return "invalid key"

def receive_web(ciphertext):
    response=requests.get(f"{BASE}/receive/{ciphertext}")
    jres =  response.json()
    for key in jres.keys():
        return jres[key]


def receive(ciphertext):
    ciphertext = bytes.fromhex(ciphertext)
    if len(ciphertext) % 16 != 0:
        return "Data length must be multiple of 16"

    cipher = AES.new(KEY, AES.MODE_CBC, KEY)
    decrypted = cipher.decrypt(ciphertext)

    try:
        decrypted.decode() # ensure plaintext is valid ascii
    except UnicodeDecodeError:
        return "Invalid plaintext: " + decrypted.hex()

    return "Your message has been received"


word = "".join([f"{ord(l):02x}" for l in "hola"*4])
print(word)

encrypted_word = encrypt_web(word)
print(encrypted_word)
b1,b2,b3= (bytes.fromhex(c) for c in chunks(receive_web(encrypted_word+("00"*16)+encrypted_word).removeprefix("Invalid plaintext: ")))
print(b1,b2,b3)
key = strxor(b1,b3).hex()
print( bytes.fromhex(get_flag_web(key)))
