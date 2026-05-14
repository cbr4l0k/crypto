from pwn import process
from Crypto.Hash.SHA256 import SHA256Hash
from Crypto.Util.number import long_to_bytes
from base64 import b64decode, b64encode

BASE_PATH = '.'
DIFFICULTY = 2

class Client:
    def __init__(self):
        self.proc = process([f"{BASE_PATH}/run"])
        self.proc.recvuntil(b'challenge (b64): ')
        challenge = b64decode(self.proc.readline().strip())

        counter = 1
        while True:
            response = long_to_bytes(counter)
            if SHA256Hash(challenge + response).digest()[:DIFFICULTY] == (b'\0' * DIFFICULTY):
                break
            counter += 1
        response_b64 = b64encode(long_to_bytes(counter))
        print(self.proc.recvuntil(b'(b64): '))
        self.proc.sendline(response_b64)
        self.proc.interactive()


def main():
    Client()

if __name__ == "__main__":
    main()
