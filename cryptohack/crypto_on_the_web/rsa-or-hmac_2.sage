# Solved using the following as a source:
# https://crypto.stackexchange.com/questions/33642/given-enough-rsa-signature-values-is-it-possible-to-determine-the-public-key-va/33644#33644

import jwt  # note this is the PyJWT module, not python-jwt
import json
import base64
import hmac
import hashlib
import asn1tools
from Crypto.Hash import SHA256
from Crypto.Signature import pkcs1_15


pkcs1 = asn1tools.compile_files('./challenge_files/pkcs1.asn', codec='der')

# Private key generated using: openssl genrsa -out rsa-or-hmac-2-private.pem 2048
with open("challenge_files/rsa-or-hmac-2-private.pem", "rb") as f:
    PRIVATE_KEY = f.read()
# Public key generated using: openssl rsa -RSAPublicKey_out -in rsa-or-hmac-2-private.pem -out rsa-or-hmac-2-public.pem
with open("challenge_files/rsa-or-hmac-2-public.pem", "rb") as f:
    PUBLIC_KEY = f.read()

FLAG = "crypto{k3y5__r__n07__p455w0rdz?}"
BASE = "https://aes.cryptohack.org/rsa-or-hmac-2"

import requests

session = requests.Session()

def force_bytes(value: Union[bytes, str]) -> bytes:
    if isinstance(value, str):
        return value.encode("utf-8")
    elif isinstance(value, bytes):
        return value
    else:
        raise TypeError("Expected a string value")

def base64url_encode(input: bytes) -> bytes:
    return base64.urlsafe_b64encode(input).strip(b"=")

def base64url_decode(input: bytes | str ) -> bytes:
    input_bytes = force_bytes(input)

    res = mod(len(input_bytes), 4)

    pad_size = mod(4 - mod(len(input_bytes), 4),4)

    return base64.urlsafe_b64decode(input_bytes + (b"="*pad_size))

def jwt_parts(token: bytes) -> tuple[bytes,bytes]:
    header_b64, payload_b64, sig_b64 = token.split(b".")
    signing_input = b".".join([header_b64, payload_b64])
    signature = base64url_decode(sig_b64)

    return signing_input, signature

def der2pem(der):
    der_b64=base64.b64encode(der).decode('ascii')

    lines=[ der_b64[i:i+64] for i in range(0, len(der_b64), 64) ]
    return (
    f"-----BEGIN RSA PUBLIC KEY-----\n"
    f"{'\n'.join(lines)}\n"
    f"-----END RSA PUBLIC KEY-----\n"
    )


def authorise(token):
    try:
        decoded = jwt.decode(token, PUBLIC_KEY, algorithms=["HS256", "RS256"])
    except Exception as e:
        return str(e)

    if "admin" in decoded and decoded["admin"]:
        return f"Welcome admin, here is your flag: {FLAG}"
    elif "username" in decoded:
        return f"Welcome {decoded['username']}"
    else:
        return "There is something wrong with your session, goodbye"


def authorise_web(token):
    r = session.get(f"{BASE}/authorise/{token}")
    r.raise_for_status()

    key = list(r.json().keys())[0]
    match key:
        case "response":
            return r.json()["response"]
        case "error":
            return r.json()["error"]
        case _:
            return f"Unexpected response from server: {key=}"


def create_session(username):
    encoded = jwt.encode(
        {"username": username, "admin": False}, PRIVATE_KEY, algorithm="RS256"
    )
    return encoded


def create_session_web(username):
    r = session.get(f"{BASE}/create_session/{username}")
    r.raise_for_status()
    return r.json()["session"]

name = "juanit"

sessions = [ create_session_web(name + f'{i:02}').encode("ascii") for i in range(2)]
parts = [jwt_parts(session) for session in sessions]

parts_numbers = [
    (
        Integer(int.from_bytes( s, 'big')),
        Integer(int.from_bytes(
                pkcs1_15._EMSA_PKCS1_V1_5_ENCODE(SHA256.new(si), len(parts[i][1])),
                'big'
        )),
    ) for i,(si,s) in enumerate(parts)
]

(sig1, m1), (sig2, m2) = parts_numbers


modulus = []

for e in [pow(2,pow(2,i))+1 for i in range(5)]:
    x = gcd(pow(sig1, e) - m1, pow(sig2, e) - m2)
    for k in range(1,100):
        if x % k == 0:
            n = x // k
            modulus.append((e,n))

pub_keys = [
    der2pem(pkcs1.encode('RSAPublicKey', {
        'modulus':int(n),
        'publicExponent':int(e)
        })) for e,n in modulus
    ]

target = jwt.decode(sessions[0], options={"verify_signature": False})
target['admin'] = True

payloads = [ ]

jwts = [ jwt.encode(
    target, pk, algorithm="HS256"
) for pk in pub_keys]

for test_jwt in jwts[::-1]:
    res = authorise_web(test_jwt)
    if 'flag' in res:
        print(res)
        break
