
from pwn import process

from Crypto.Util.Padding import unpad, pad
from Crypto.Util.strxor import strxor


BASE_PATH = '.'
BLOCK_SIZE = 16


def blocks(text: bytes) -> list[bytes]:
    return [
        text[i : i + BLOCK_SIZE]
        for i in range(0, len(text), BLOCK_SIZE)
    ]


class Client:
    def __init__(self):
        self.worker = process([f"{BASE_PATH}/run"])
        for _ in range(7):
            self.worker.readline()
        self.e = int(self.worker.readline().strip().split()[1],16)
        self.d = int(self.worker.readline().strip().split()[1],16)
        self.n = int(self.worker.readline().strip().split()[1],16)
        self.c = int(self.worker.readline().strip().split()[1],16)

        ans = hex(pow(self.c,self.d,self.n))
        print()
        self.worker.sendline(ans.encode())
        print(self.worker.readline().split()[2].decode())



def main():
    client = Client()







if __name__ == "__main__":
    main()
