import requests
from string import printable
import base64
from html.parser import HTMLParser

BASE_URL = "http://challenge.localhost:3333"
XPATH = "/html/body/pre"
BLOCK_SIZE = 16


class PreParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_pre = False
        self.content = ""

    def handle_starttag(self, tag, attrs):
        if tag == "pre":
            self.in_pre = True

    def handle_endtag(self, tag):
        if tag == "pre":
            self.in_pre = False

    def handle_data(self, data):
        if self.in_pre:
            self.content += data


def pad(message: str = "", block_size: int = 16):
    padding_length = block_size - (len(message) % block_size)
    pad =  message + (bytes([padding_length]) * padding_length)
    return pad


def blocks(text: str) -> list[str]:
    return [text[i : i + BLOCK_SIZE * 2] for i in range(0, len(text), BLOCK_SIZE * 2)]


def extract_current_ciphertext() -> bytes:
    res = requests.get(BASE_URL, timeout=10)
    res.raise_for_status()

    parser = PreParser()
    parser.feed(res.text)

    ciphertext_b64 = parser.content
    ciphertext_bytes = base64.b64decode(ciphertext_b64)

    return ciphertext_bytes

def reset_database():
    res = requests.post(BASE_URL+'/reset')
    res.raise_for_status()

def submit_to_database(message=''):
    res = requests.post(BASE_URL, data={'content':message})
    res.raise_for_status()

reset_database()
original = blocks(extract_current_ciphertext().hex())
print("=== INITIAL ===")
print(original)
print()
original_size = len(original)

initial_pad_size = 0

while len(blocks(extract_current_ciphertext().hex())) <= original_size:
    initial_pad_size += 1
    submit_to_database()


print(blocks(extract_current_ciphertext().hex()))
print(initial_pad_size)
reset_database()
submit_to_database(( 'a' * ( initial_pad_size - 1) ))


FLAG_PRIMER = lambda flag:   b'a' * (initial_pad_size + len(flag))
FLAG = b"MNOPQRSTUVWXYZ}"

# print()
# reset_database()
# submit_to_database(pad(( b"L" + FLAG )[:BLOCK_SIZE]) + FLAG_PRIMER(FLAG))
# print(blocks(extract_current_ciphertext().hex()))
print(original_size)

while not FLAG.startswith(b"{"): #}
    for l in printable:
        reset_database()
        submit_to_database(pad(( l.encode() + FLAG )[:BLOCK_SIZE]) + FLAG_PRIMER(FLAG))
        b = blocks(extract_current_ciphertext().hex())
        lhs = b[0]
        rhs = b[original_size+2]

        if lhs == rhs:
            FLAG = l.encode() + FLAG
            print(f"Found match {l}")
            print(f"{len(FLAG)=}")
            print(b)
