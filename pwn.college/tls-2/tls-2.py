import json
import secrets
from base64 import b64decode, b64encode
from pathlib import Path
from math import gcd
from typing import Any

from Crypto.Util.number import getPrime, long_to_bytes
from Crypto.Hash.SHA256 import SHA256Hash
from pwn import process

BINARY_PATH = Path("./run")
ROOT_SIGNER = "root"
RSA_SIGNATURE_SIZE = 256


class ChallengeClient:
    def __init__(self, binary_path: Path = BINARY_PATH) -> None:

        self.process = process([str(binary_path)])

        self.root_private_exponent: int
        self.root_certificate: dict[str, Any]
        self.root_signature: bytes
        self.user_key: dict[str, Any]

        self.modulus: int
        self.generator: int
        self.root_private_exponent: int
        self.username: str
        self.alice_public: int
        print(self)

    def __repr__(self) -> str:
        def short_int(value: int | None, chars: int = 12) -> str:
            if value is None:
                return "None"

            hex_value = hex(value)
            if len(hex_value) <= chars + 2:
                return hex_value

            return f"{hex_value[:chars // 2 + 2]}…{hex_value[-chars // 2:]}"

        modulus = getattr(self, "modulus", None)
        generator = getattr(self, "generator", None)
        username = getattr(self, "username", None)
        alice_public = getattr(self, "alice_public", None)
        root_certificate = getattr(self, "root_certificate", None)
        user_key = getattr(self, "user_key", None)
        root_private_exponent = getattr(self, "root_private_exponent", None)

        return (
            f"{type(self).__name__}("
            f"username={username!r}, "
            f"modulus={short_int(modulus)}, "
            f"modulus_bits={modulus.bit_length() if modulus is not None else None}, "
            f"generator={short_int(generator)}, "
            f"alice_public={short_int(alice_public)}, "
            f"root_certificate={'loaded' if root_certificate is not None else 'not loaded'}, "
            f"user_key={'loaded' if user_key is not None else 'not loaded'}, "
            f"root_private_exponent={short_int(root_private_exponent)}"
            f")"
        )

    def run(self) -> None:
        self._read_root_credentials()

        certificate = self._build_user_certificate()
        signature = self._sign_certificate(certificate)

        self._send_certificate(certificate, signature)
        self._read_secret_cipher()

    def _read_secret_cipher(self) -> None:
        self.process.recvuntil(b"secret ciphertext (b64): ")
        ciphered = int.from_bytes(b64decode(self.process.readline().strip()), "little")
        flag = long_to_bytes(pow(ciphered,self.user_key['d'], self.user_key['n'])).decode().strip()

        flag = flag[::-1]

        print(f"{flag=}")



    def _read_root_credentials(self) -> None:
        self.process.recvuntil(b"p: ")
        self.modulus = int(
            self.process.readline().strip(),
            16,
        )

        self.process.recvuntil(b"g: ")
        self.generator = int(
            self.process.readline().strip(),
            16,
        )

        self.process.recvuntil(b"root key d: ")
        self.root_private_exponent = int(
            self.process.readline().strip(),
            16,
        )

        self.process.recvuntil(b"root certificate (b64): ")
        self.root_certificate = json.loads(b64decode(self.process.readline().strip()))

        self.process.recvuntil(b"root certificate signature (b64): ")
        self.root_signature = b64decode(self.process.readline().strip())

        self.process.recvuntil(b"name: ")
        self.username = self.process.readline().strip().decode()

        self.process.recvuntil(b"A: ")
        self.alice_public = int(
            self.process.readline().strip(),
            16,
        )

    def _build_user_certificate(self) -> dict[str, Any]:
        p = getPrime(384)
        q = getPrime(384)
        phi = lambda _p,_q: (_p-1) * (_q-1)

        while q == p and gcd(phi(p,q),3) != 1:
            q = getPrime(384)

        self.user_key = { "n": p * q, "e": 7, "d": pow(7,-1,phi(p,q))  }
        certificate = {
            "name": self.username,
            "key": {
                "e": self.user_key['e'],
                "n": self.user_key['n'],
            },
            "signer": ROOT_SIGNER,
        }

        print(f"User certificate: {certificate}")
        return certificate

    def _sign_certificate(self, certificate: dict[str, Any]) -> bytes:
        certificate_data = self._serialize_certificate(certificate)
        certificate_hash = SHA256Hash(certificate_data).digest()

        modulus = self.root_certificate["key"]["n"]
        hash_integer = int.from_bytes(certificate_hash, byteorder="little")

        signature_integer = pow(
            hash_integer,
            self.root_private_exponent,
            modulus,
        )

        return signature_integer.to_bytes(
            RSA_SIGNATURE_SIZE,
            byteorder="little",
        )

    def _send_certificate(
        self,
        certificate: dict[str, Any],
        signature: bytes,
    ) -> None:
        certificate_data = self._serialize_certificate(certificate)

        self.process.recvuntil(b"user certificate (b64): ")
        self.process.sendline(b64encode(certificate_data))

        self.process.recvuntil(b"user certificate signature (b64): ")
        self.process.sendline(b64encode(signature))

    @staticmethod
    def _serialize_certificate(certificate: dict[str, Any]) -> bytes:
        return json.dumps(certificate).encode()


def main() -> None:
    client = ChallengeClient()
    client.run()


if __name__ == "__main__":
    main()
