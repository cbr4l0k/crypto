from pwn import *
import base64
import codecs
import json

r = remote('socket.cryptohack.org', 13377, level = 'debug')

def json_recv():
    line = r.recvline()
    return json.loads(line.decode())

def json_send(hsh):
    request = json.dumps(hsh).encode()
    r.sendline(request)


received = json_recv()

for i in range(100):
    chal_type = received['type']
    chal_enc = received['encoded']
    print(i, chal_type)
    match chal_type:
        case "base64":
            decoded = base64.b64decode(chal_enc.encode()).decode()
        case "hex":
            decoded = bytes.fromhex(chal_enc).decode()
        case "rot13":
            decoded = codecs.decode(chal_enc, 'rot_13')
        case "bigint":
            decoded = bytes.fromhex(chal_enc[2:]).decode()
        case "utf-8":
            decoded = "".join([chr(int(n)) for n in chal_enc ])
        case _:
            decoded = "not in list"

    json_send({"decoded": decoded})
    received = json_recv()

received = json_recv()
json_send({"decoded": decoded})
print(received)

print("Received type: ")
print(received["type"])
print("Received encoded value: ")
print(received["encoded"])

to_send = {
    "decoded": "changeme"
}
json_send(to_send)

json_recv()
