import base64
import json
import jwt # note this is the PyJWT module, not python-jwt

SECRET_KEY = bytes(16)
FLAG = "crypto{k3y5__r__n07__p455w0rdz?}"
BASE = "https://aes.cryptohack.org/no-way-jose"

import requests
session = requests.Session()

def authorise(token):
    token_b64 = token.replace('-', '+').replace('_', '/') # JWTs use base64url encoding
    try:
        header = json.loads(base64.b64decode(token_b64.split('.')[0] + "==="))
    except Exception as e:
        return str(e)

    if "alg" in header:
        algorithm = header["alg"]
    else:
        return "There is no algorithm key in the header"

    if algorithm == "HS256":
        try:
            decoded = jwt.decode(token, SECRET_KEY, algorithms=['HS256'])
        except Exception as e:
            return str(e)
    elif algorithm == "none":
        try:
            decoded = jwt.decode(token, algorithms=["none"], options={"verify_signature": False})
        except Exception as e:
            return str(e)
    else:
        return "Cannot decode token"

    if "admin" in decoded and decoded["admin"]:
        return f"Welcome admin, here is your flag: {FLAG}"
    elif "username" in decoded:
        return f"Welcome {decoded['username']}"
    else:
        return  "There is something wrong with your session, goodbye"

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
    encoded = jwt.encode({'username': username, 'admin': False}, SECRET_KEY, algorithm='HS256')
    return encoded

def create_session_web(username):
    r = session.get(f"{BASE}/create_session/{username}")
    r.raise_for_status()
    return r.json()["session"]

if __name__ == "__main__":
    name = 'juanito'
    session_token = create_session_web(name)
    session_jwt = jwt.decode(session_token, options={"verify_signature": False})

    payload_values = {'username': name, "admin": True}
    payload = jwt.encode(payload_values, None, algorithm="none")

    answer = authorise_web(payload)

    print(f"{answer=}")
