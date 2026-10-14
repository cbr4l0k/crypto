#!/usr/bin/env python3

from Crypto.Util.number import bytes_to_long, long_to_bytes
import base64
import codecs
import random

FLAG = "crypto{????????????????????}"
ENCODINGS = [
    "base64",
    "hex",
    "rot13",
    "bigint",
    "utf-8",
]
WORDS = list('abcdefghijklmnopqrstuvwxyz0123456789')


class Challenge():
    def __init__(self):
        self.no_prompt = True # Immediately send data from the server without waiting for user input
        self.challenge_words = ""
        self.stage = 0

    def create_level(self):
        self.stage += 1
        self.challenge_words = "_".join(random.choices(WORDS, k=3))
        encoding = random.choice(ENCODINGS)

        if encoding == "base64":
            encoded = base64.b64encode(self.challenge_words.encode()).decode() # wow so encode
        elif encoding == "hex":
            encoded = self.challenge_words.encode().hex()
        elif encoding == "rot13":
            encoded = codecs.encode(self.challenge_words, 'rot_13')
        elif encoding == "bigint":
            encoded = hex(bytes_to_long(self.challenge_words.encode()))
        elif encoding == "utf-8":
            encoded = [ord(b) for b in self.challenge_words]

        return {"type": encoding, "encoded": encoded}

    #
    # This challenge function is called on your input, which must be JSON
    # encoded
    #
    def challenge(self, your_input):
        if self.stage == 0:
            return self.create_level()
        elif self.stage == 100:
            self.exit = True
            return {"flag": FLAG}

        if self.challenge_words == your_input["decoded"]:
            return self.create_level()

        return {"error": "Decoding fail"}


c = Challenge()
received = c.challenge({})
for i in range(100):

    chal_type = received['type']
    chal_enc = received['encoded']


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

    chal = c.challenge({"decoded": decoded})
    print(decoded, chal_type)
received = c.challenge({"decoded": decoded})
print(received)
