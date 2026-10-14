from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad
from pwn import *
import hashlib
import json


def is_pkcs7_padded(message):
    padding = message[-message[-1]:]
    return all(padding[i] == len(padding) for i in range(0, len(padding)))


def decrypt_flag(shared_secret: int, iv: str, ciphertext: str):
    # Derive AES key from shared secret
    sha1 = hashlib.sha1()
    sha1.update(str(shared_secret).encode('ascii'))
    key = sha1.digest()[:16]
    # Decrypt flag
    ciphertext = bytes.fromhex(ciphertext)
    iv = bytes.fromhex(iv)
    cipher = AES.new(key, AES.MODE_CBC, iv)
    plaintext = cipher.decrypt(ciphertext)

    if is_pkcs7_padded(plaintext):
        return unpad(plaintext, 16).decode('ascii')
    else:
        return plaintext.decode('ascii')

HOST = "socket.cryptohack.org"
PORT = 13379

context.log_level = "info"
context.timeout = 10

io = remote(HOST, PORT)

# g = generator
# p = prime modulus

# Alice generates a private key: a. And sends A=g^a
# Alice sends: (p,g,A)

d = io.recvuntil(b"Bob: ")
print(d)
payload1 = json.dumps({"supported":["DH64"]}).encode()
io.sendline(payload1)

d = io.recvuntil(b"Alice: ")
payload2 = json.dumps({"chosen":"DH64"}).encode()
io.sendline(payload2)

d = io.recvline().decode()
data = json.loads(d.replace("Intercepted from Alice: ", ""))

p = int(data['p'], 16)
g = int(data['g'], 16)
A = int(data['A'], 16)

d = io.recvline().decode()
data = json.loads(d.replace("Intercepted from Bob: ", ""))

B = int(data['B'], 16)

d = io.recvline().decode()
data = json.loads(d.replace("Intercepted from Alice: ", ""))

iv = data['iv']
encrypted_flag = data['encrypted_flag']

print(f"{p=}")
print(f"{g=}")
print(f"{A=}")
print(f"{B=}")
print(f"{iv=}")
print(f"{encrypted_flag=}")

iv='89b40a381233d403119b0910b0b1c605'
encrypted_flag='9168726613b563c956171f21165a0773edd051950ab04c1bb92e9cb78f39ad8a'

"""
Solved using sagemath as a terminal, because I'm way too noob to actually use it in python.

I ran:

    ```
    G = Integers(p)
    a = discrete_log(G(A), G(g))
    shared = G(B) ** a
    ```
"""

print(decrypt_flag(12617116554814858855, iv, encrypted_flag))
