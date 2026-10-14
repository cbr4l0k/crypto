from Crypto.Cipher import AES

KEY = bytes(16)
FLAG = "crypto{bl0ck_c1ph3r5_4r3_f457_!}"
FLAG = "crypto{bl0ck_c1p"
a = [
        FLAG[16*i:16*(i+1)] for i in range(2)
        ]



def encrypt_flag():
    cipher = AES.new(KEY, AES.MODE_ECB)
    encrypted = cipher.encrypt(FLAG.encode())

    return {"ciphertext": encrypted.hex()}

def decrypt(ciphertext):
    ciphertext = bytes.fromhex(ciphertext)

    cipher = AES.new(KEY, AES.MODE_ECB)
    try:
        decrypted = cipher.decrypt(ciphertext)
    except ValueError as e:
        return {"error": str(e)}

    return {"plaintext": decrypted.hex()}

if __name__ == "__main__":
    print(a)
    print([ encrypt_flag()["ciphertext"][32*i:32*(i+1)] for i in range(2) ])
