from pwn import process

from Crypto.Util.Padding import unpad
from Crypto.Util.strxor import strxor


BASE_PATH = '.'
BLOCK_SIZE = 16


def blocks(text: bytes) -> list[bytes]:
    return [
        text[i : i + BLOCK_SIZE]
        for i in range(0, len(text), BLOCK_SIZE)
    ]


def a_2_b(x):
    return x ^ (x - 1)


class Client:
    def __init__(self):
        self.worker = process([f"{BASE_PATH}/worker"])
        self.worker.readline()

    def get_sleep_code(self, as_blocks: bool = True):
        dispatcher = process([f"{BASE_PATH}/dispatcher"])
        code = dispatcher.readline().decode().split()[-1]
        dispatcher.close()

        raw_code = bytes.fromhex(code)
        return blocks(raw_code) if as_blocks else raw_code

    def get_pw_code(self, as_blocks: bool = True):
        dispatcher = process([f"{BASE_PATH}/dispatcher", "pw"])
        code = dispatcher.readline().decode().split()[-1]
        dispatcher.close()

        raw_code = bytes.fromhex(code)
        return blocks(raw_code) if as_blocks else raw_code

    def try_task(self, payload: bytes):
        self.worker.sendline(payload)
        return self.worker.readline()


def climb_the_padding(tmp_iv, current):
    for i in range(-current + 1, 0):
        tmp_iv[i] = (a_2_b(current) ^ tmp_iv[i]) & 0xFF


def main():
    client = Client()

    iv, ct, pad = client.get_pw_code()

    current = 1
    tmp_iv = bytearray(len(iv))

    for i in range(1, BLOCK_SIZE + 1):
        for j in range(1, 256):
            tmp_iv[-i] = j

            payload = f"TASK: {tmp_iv.hex()}{ct.hex()}".encode()
            res = client.try_task(payload)

            if b"Unknown command!" in res:
                current += 1
                climb_the_padding(tmp_iv, current)

                print(bytes(tmp_iv).hex())
                break

    max_pad = bytearray([17 for _ in range(BLOCK_SIZE)])

    plaintext = strxor(
        strxor(bytes(max_pad), bytes(tmp_iv)),
        bytes(iv),
    )

    print(unpad(plaintext+b'\x10'*16, BLOCK_SIZE).decode())


if __name__ == "__main__":
    main()
