from pwn import process
from Crypto.Util.number import long_to_bytes, bytes_to_long
from base64 import b64decode

from Crypto.Util.Padding import unpad, pad
from Crypto.Util.strxor import strxor


BASE_PATH = '.'

class Client:
    def __init__(self):
        e = 0x10001
        p = 2**256 + 297
        q = 2**256 + 301
        n = p * q
        d = pow(e, -1, (p-1)*(q-1))

        self.worker = process([f"{BASE_PATH}/run"])
        self.worker.recvuntil(b'e: ')
        self.worker.sendline(hex(e).encode())
        self.worker.recvuntil(b'n: ')
        self.worker.sendline(hex(n).encode())
        c = int(self.worker.readline().strip().split()[1], 16)

        res = pow(c, d, n)
        self.worker.sendline(hex(res).encode())
        flag_b64 = b64decode(self.worker.readline().split()[4])
        flag_long = pow(int.from_bytes(flag_b64, byteorder='little'),d,n)

        print(flag_long.to_bytes(80, byteorder='little'))





def main():
    client = Client()

if __name__ == "__main__":
    main()
