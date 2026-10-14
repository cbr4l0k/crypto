from Crypto.Cipher import AES
from collections import defaultdict
import requests
import os

KEY = os.urandom(16)
cipher = AES.new(KEY, AES.MODE_ECB)


class StepUpCounter(object):
    def __init__(self, step_up=False):
        self.value = os.urandom(16).hex()
        self.step = 1
        self.stup = step_up

    def increment(self):
        if self.stup:
            self.newIV = hex(int(self.value, 16) + self.step)
        else:
            self.newIV = hex(int(self.value, 16) - self.stup)
        self.value = self.newIV[2:len(self.newIV)]
        return bytes.fromhex(self.value.zfill(32))

    def __repr__(self):
        self.increment()
        return self.value



def encrypt():
    similar_chunks = defaultdict(int)
    ctr = StepUpCounter()

    out = []
    with open("./bean_flag.png", 'rb') as f:
        block = f.read(16)
        while block:
            testo = ctr.increment()
            similar_chunks[testo.hex()] += 1
            keystream = cipher.encrypt(testo)
            xored = [a^b for a, b in zip(block, keystream)]
            out.append(bytes(xored).hex())
            block = f.read(16)
    return ''.join(out)

ciphertext = encrypt()

ciphertext_chunks = [ bytes.fromhex(c) for c in chunks(ciphertext)]

base_chunk = ciphertext_chunks[0]

new_chunks = [bytes([a^b for a,b in zip(base_chunk,chunk)]).hex() for chunk in ciphertext_chunks]

text = "".join(new_chunks)



cipher_bytes = bytes.fromhex(ciphertext)
num_bytes = len(cipher_bytes)
num_pixels = int((num_bytes+2)/3)
W = H = int(math.ceil(num_pixels ** 0.5))

imagedata = cipher_bytes + b'\0' * (W*H*3 - num_bytes)
image = Image.frombytes('RGB', (W, H), imagedata)

image.save("output.png")
