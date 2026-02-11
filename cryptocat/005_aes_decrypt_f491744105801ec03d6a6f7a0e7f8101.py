from consts import S_BOX, INV_S_BOX
from completed import expand_key, add_round_key, N_ROUNDS
from completed import inv_mix_columns, inv_shift_rows, sub_bytes

key = b"\xc3,\\\xa6\xb5\x80^\x0c\xdb\x8d\xa5z*\xb6\xfe\\"
ciphertext = b"\xd1O\x14j\xa4+O\xb6\xa1\xc4\x08B)\x8f\x12\xdd"


def decrypt(key, ciphertext):
    round_keys = expand_key(
        key
    )  # Remember to start from the last round key and work backwards through them when decrypting

    # Convert ciphertext to state matrix
    # block = [
    #         list(ciphertext[i*4:(i+1)*4]) for i in range(4)
    #         ]
    # print(round_keys)

    # block = add_round_key(block, round_keys[-1])
    # print(range(N_ROUNDS -1, 0, -1))

    # for i in range(N_ROUNDS -1, 0, -1):
    #     inv_shift_rows(block)
    # block = sub_bytes(block, INV_S_BOX)
    # block = add_round_key(block, round_keys[i])


#     # Initial add round key step
#
#     for i in range(N_ROUNDS - 1, 0, -1):
#         pass # Do round
#
#     # Run final round (skips the InvMixColumns step)
#
#     # Convert state matrix to plaintext
#
#     return plaintext


decrypt(key, ciphertext)
