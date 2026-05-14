from pwn import process
from base64 import b64decode, b64encode


BASE_PATH = '.'

def test_payload(payload:bytes):
    proc = process([f"{BASE_PATH}/worker", payload])
    proc.recvuntil(b"Received signed command: ")
    proc.readline()
    print(proc.readline().decode())
    proc.close()



def main():
    n = int(open(f"{BASE_PATH}/key-n").read(), 16)
    e = int(open(f"{BASE_PATH}/key-e").read(), 16)

    a = int.from_bytes(b'flag', 'little') // 2
    b = 2

    lhs = b64encode(a.to_bytes(256, 'little').rstrip(b'\x00'))
    rhs = b64encode(b.to_bytes(256, 'little').rstrip(b'\x00'))

    proc = process([f"{BASE_PATH}/dispatcher", lhs])
    proc.recvuntil(b': ')
    lhs_b64 = proc.readline().strip()
    lhs_bytes = b64decode(lhs_b64)
    lhs_long = int.from_bytes(lhs_bytes, byteorder='little')
    proc.close()

    proc = process([f"{BASE_PATH}/dispatcher", rhs])
    proc.recvuntil(b': ')
    rhs_b64 = proc.readline().strip()
    rhs_bytes = b64decode(rhs_b64)
    rhs_long = int.from_bytes(rhs_bytes, byteorder='little')
    proc.close()

    payload_long = ( lhs_long * rhs_long ) % n
    payload_bytes =  payload_long.to_bytes(556, byteorder='little').rstrip(b'\x00')
    payload_b64 = b64encode(payload_bytes)
    test_payload(payload_b64)

if __name__ == "__main__":
    main()
