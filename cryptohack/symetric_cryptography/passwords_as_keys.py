from multiprocessing import Pool, cpu_count
from Crypto.Cipher import AES
import hashlib

TARGET_PREFIX = b"crypto"
CIPHERTEXT_HEX = "c92b7734070205bdf6c0087a751466ec13ae15e6f1bcdd3f3a535ec0f4bbae66"
CIPHERTEXT_SHORT = bytes.fromhex(CIPHERTEXT_HEX[:32])
CIPHERTEXT_LONG = bytes.fromhex(CIPHERTEXT_HEX)

def try_word(word: str):
    word = word.strip()
    if not word:
        return None

    key = hashlib.md5(word.encode()).digest()

    try:
        cipher = AES.new(key, AES.MODE_ECB)
        decrypted = cipher.decrypt(CIPHERTEXT_SHORT)
    except ValueError:
        return None

    if decrypted.startswith(TARGET_PREFIX):
        return word, key.hex(), cipher.decrypt(CIPHERTEXT_LONG)

    return None

if __name__ == "__main__":
    with open("words") as f:
        words = [w.strip() for w in f if w.strip()]

    for word in words:
        result = try_word(word)
        if result is not None:
            word, key_hex, plaintext = result
            print("keyword:", word)
            print("key:", key_hex)
            print("plaintext:", plaintext)
            break
