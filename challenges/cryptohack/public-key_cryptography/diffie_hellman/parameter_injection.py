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
PORT = 13371

context.log_level = "info"
context.timeout = 3

io = remote(HOST, PORT)

# g = generator
# p = prime modulus

# Alice generates a private key: a. And sends A=g^a
# Alice sends: (p,g,A)

d = io.recvuntil(b"Bob: ")

d = d.decode().replace("Intercepted from Alice: ", "").strip()
d = d.replace("\nSend to Bob:", "")

data = json.loads(d)
print("Alice sends the following information")
print("="*30)
p = int(data['p'], 16)
g = int(data['g'], 16)
A = int(data['A'], 16)
print(f"{p=}")
print(f"{g=}")
print(f"{A=}")
print("="*30)

print("\nI'm eve")
print("And here, I generate my own private key and public keys: e, E\n")

e = 13377331
E = pow(g, e, p)
secret_with_alice = pow(A,e,p)
print(f"{e=}")
print(f"{E=}")
print(f"{secret_with_alice=}")

print("\nAnd I'll use them to trick Bob into thinking I'm Alice:\n")

payload_bob = json.dumps({
    "p":hex(p),
    "g":hex(g),
    "A":hex(E),
    }).encode()

print(payload_bob)
print()
print("="*30)
print("\nBob responded with his public key B:\n")
io.sendline(payload_bob)

d = io.recvuntil(b"Alice: ")
d = d.decode().replace("Intercepted from Bob: ", "").strip()
d = d.replace("\nSend to Alice:", "")

data = json.loads(d)

B = int(data['B'], 16)

print(f"{B=}")
print("\nWhich I'll ignore for now...\n")
print("="*30)

print("\n... and send to Alice my public key: E")

payload_alice = json.dumps({
    "B":hex(E),
    }).encode()
io.sendline(payload_alice)

d = io.recvline()
d = d.decode().replace("Intercepted from Alice: ", "").strip()

print("\nTo which Alice responds with the encrypted flag:\n")

data = json.loads(d)

iv = data['iv']
ciphertext = data['encrypted_flag']

print(f"{iv=}")
print(f"{ciphertext=}")

print("="*30)

print("\nNow, I'll use the secret with Alice to decrypt the flag:\n")

print(decrypt_flag(secret_with_alice, iv, ciphertext))
