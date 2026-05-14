from Crypto.Util.strxor import strxor
from Crypto.Util.Padding import pad

data = bytes.fromhex('6ea4f4b61d67aad804d7e4ff6c4cdb048a219f1849512661bb668bb3eed4e6e8')

iv, ciphertext = data[:16], data[16:]

print("TASK:",strxor(strxor(iv, pad(b'sleep', 16)), pad(b'flag', 16)).hex() + ciphertext.hex())
