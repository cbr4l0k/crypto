from Crypto.Util.strxor import strxor
from Crypto.Util.Padding import pad

data = bytes.fromhex('6ea4f4b61d67aad804d7e4ff6c4cdb048a219f1849512661bb668bb3eed4e6e8')

iv, iv_pad, ciphertext = data[:len("sleep")], data[len("sleep"):16], data[16:]

niv = strxor(b"flag", b"sleep") # Replace

final_message = (strxor(niv,iv) + iv_pad + ciphertext).hex()
print(f"TASK: {final_message}")
