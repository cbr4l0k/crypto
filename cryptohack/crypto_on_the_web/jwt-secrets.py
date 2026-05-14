import jwt # note this is the PyJWT module, not python-jwt


SECRET_KEY = "secret"
FLAG = "crypto{k3y5__r__n07__p455w0rdz?}"
BASE = "https://aes.cryptohack.org/jwt-secrets"

import requests
session = requests.Session()

def authorise(token):
    try:
        decoded = jwt.decode(token, SECRET_KEY, algorithms=['HS256'])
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
    encoded = jwt.encode({'username': username, 'admin': False}, SECRET_KEY, algorithm='HS256')
    return {"session": encoded}


def create_session_web(username):
    r = session.get(f"{BASE}/create_session/{username}")
    r.raise_for_status()
    return r.json()["session"]



if __name__ == "__main__":
    name = 'juanito'
    session_token = create_session_web(name)
    session_jwt = jwt.decode(session_token, options={"verify_signature": False})

    payload_values = {'username': name, "admin": True}
    payload = jwt.encode(payload_values, SECRET_KEY, algorithm="HS256")

    answer = authorise_web(payload)

    print(f"{answer=}")
