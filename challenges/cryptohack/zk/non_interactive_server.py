from utils import listener
from Crypto.Util.number import bytes_to_long
from hashlib import sha512

# Diffie-Hellman group (512 bits)
# p = 2*q + 1 where p,q are both prime, and 2 modulo p generates a group of order q
p = 0x1ED344181DA88CAE8DC37A08FEAE447BA3DA7F788D271953299E5F093DF7AACA987C9F653ED7E43BAD576CC5D22290F61F32680736BE4144642F8BEA6F5BF55EF
q = 0xF69A20C0ED4465746E1BD047F57223DD1ED3FBC46938CA994CF2F849EFBD5654C3E4FB29F6BF21DD6ABB662E911487B0F9934039B5F20A23217C5F537ADFAAF7
g = 2

FLAG = b"crypto{????????????????????}"

# w,y for the relation `g^w = y mod P` we want to prove knowledge of
# w = random.randint(0,q)
# y = pow(g,w,P)
w = 0xDB968F9220C879B58B71C0B70D54EF73D31B1627868921DFC25F68B0B9495628B5A0EA35A80D6FD4F2F0E452116E125DC5E44508B1AAEC89891DDDF9A677DDC0
y = 0x1A1B551084AC43CC3AE2DE2F89C6598A081F220010180E07EB62D0DEE9C7502C1401D903018D9D7B06BFF2D395C46795AA7CD8765DF5EBE7414B072C8289170F0

assert (y % p) >= 1
assert pow(y, q, p) == 1


class Challenge:
    def __init__(self):
        self.before_input = (
            f"Send me a nizk showing that you know `w` such that y = g^w mod p\n"
        )
        self.state = "CHALLENGE"
        self.no_prompt = True

    def challenge(self, msg):
        if self.state == "CHALLENGE":
            self.state = "PROVE"
            return {"y": y}

        elif self.state == "PROVE":
            # Prover computes (a,z) such that the transcript (a, e=hash(a), z) is an accepting transcript
            # Note that in a real protocol, you'd want to hash a lot for e. (public parameters, sesion information, etc etc)
            self.a = msg["a"]
            self.z = msg["z"]

            if (self.a % p) < 1 or pow(self.a, q, p) != 1:
                self.exit = True
                return {"error": "Invalid value"}

            # verifier computes challenge in same way as prover
            fiat_shamir_input = str(self.a).encode()
            self.e = bytes_to_long(sha512(fiat_shamir_input).digest()) % 2**511

            self.exit = True

            # Verifier checks g^z = A*h^e mod p
            if pow(g, self.z, p) == (self.a * pow(y, self.e, p)) % p:
                return {
                    "flag": FLAG.decode(),
                    "message": "You convinced me you know an `w` such that g^w = y mod p!",
                }
            else:
                return {"error": "something went wrong :("}
                print("something went wrong :(")


import builtins

builtins.Challenge = Challenge  # hack to enable challenge to be run locally, see https://cryptohack.org/faq/#listener
listener.start_server(port=13428)
