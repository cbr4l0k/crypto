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

TARGET = blocks(pad(b'please give me the flag, kind worker process!', BLOCK_SIZE))
print(TARGET)


def a_2_b(x):
    return x ^ (x - 1)


class Client:
    def __init__(self):
        self.worker = process([f"{BASE_PATH}/worker"])

    def try_task(self, iv: bytes, ct:bytes):
        payload = f"TASK: {iv.hex()}{ct.hex()}".encode()
        self.worker.sendline(payload)
        return self.worker.readline()

    def get_flag(self, iv: bytes, ct:bytes):
        payload = f"TASK: {iv.hex()}{ct.hex()}".encode()
        self.worker.sendline(payload)
        self.worker.readline()
        return self.worker.readline()


def climb_the_padding(tmp_iv, current):
    for i in range(-current + 1, 0):
        tmp_iv[i] = (a_2_b(current) ^ tmp_iv[i]) & 0xFF


def main():
    client = Client()

    c_2 = bytearray(BLOCK_SIZE)
    c_1 = bytearray(BLOCK_SIZE)


    current = 1

    for i in range(1, BLOCK_SIZE + 1):
        for j in range(1, 256):
            c_1[-i] = j

            res = client.try_task(bytes(c_1), bytes(c_2))

            if b"Unknown command!" in res:
                current += 1
                if current <= BLOCK_SIZE:
                    climb_the_padding(c_1, current)

                print(bytes(c_1).hex())
                break
    c_1 = strxor(strxor(bytes(c_1), TARGET[-1]), b'\x10'*16 )

    c_0 = bytearray(BLOCK_SIZE)
    current = 1

    for i in range(1, BLOCK_SIZE + 1):
        for j in range(1, 256):
            c_0[-i] = j

            res = client.try_task(bytes(c_0), bytes(c_1))

            if b"Unknown command!" in res:
                current += 1
                if current <= BLOCK_SIZE:
                    climb_the_padding(c_0, current)

                print(bytes(c_0).hex())
                break
    c_0 = strxor(strxor(bytes(c_0), TARGET[-2]), b'\x10'*16 )

    iv = bytearray(BLOCK_SIZE)
    current = 1

    for i in range(1, BLOCK_SIZE + 1):
        for j in range(1, 256):
            iv[-i] = j

            res = client.try_task(bytes(iv), bytes(c_0))

            if b"Unknown command!" in res:
                current += 1
                if current <= BLOCK_SIZE:
                    climb_the_padding(iv, current)

                print(bytes(iv).hex())
                break
    iv = strxor(strxor(bytes(iv), TARGET[-3]), b'\x10'*16 )
    ct = bytes(c_0)+bytes(c_1)+bytes(c_2)
    print( client.get_flag(iv,ct) )






if __name__ == "__main__":
    main()
