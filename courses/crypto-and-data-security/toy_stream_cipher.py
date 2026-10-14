from Crypto.Util.strxor import strxor

def super_secure_keystream_generator(seed: bytes, ks_length: int) -> bytes:
    INDICES = [1, 4, 6, 8, 10, 12, 13, 15, 17, 18, 20, 21, 22, 32]
    MASK = sum(1 << 32 - i for i in INDICES)
    output_bis = 0
    state = int.from_bytes(seed, "big")
    for j in range(ks_length * 8):
        output_bis <<= 1
        output_bis |= state & 1
        nbit = (state & MASK).bit_count() & 1
        state = (state >> 1) | (nbit << 31)
    return output_bis.to_bytes(ks_length, byteorder="big")


target = b"From"

ciphertext = "9e51f3015ba67f52ecb6bdcc95c94347ae0acb252717625ab777c21ffd8fa261fab3ae5cd31bfb58e8a09007ea672779166d42c3b0b30e54db91e8b797622552473cdd0156fb52f60f5a9fe45f751ef092dd6cb2df867d9d879e2bf2cafb124d09c764c97a8e19cafeab30e97f2e52ceb3b6b83330"

ciphertext = bytes.fromhex(ciphertext)

initial = ciphertext[: len(target)]

seed = int("".join([f"{n:08b}" for n in strxor(target, initial)])[:32][::-1], 2)
print(f"seed: {seed:02x}")

seed = bytes.fromhex(f"{seed:02x}")


ks_len = len(ciphertext)
ssk = super_secure_keystream_generator(seed, ks_len)

print(strxor(ciphertext, ssk))
