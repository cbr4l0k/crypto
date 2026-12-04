# Stern's signature scheme, Section 3.2 of
#   P. S. Roy, K. Morozov, K. Fukushima, S. Kiyomoto,
#   "Evaluation of Code-based Signature Schemes", IACR ePrint 2019/544.
#
# Run: sage stern.sage [80|128]

import hashlib
import secrets
import sys
import time
from collections import namedtuple

F = GF(2)

# Table 3: security level -> (n, k, w, delta)
TABLE_3 = {
    80:  (620,  310, 68,  137),
    128: (1024, 512, 112, 219),
}

Params = namedtuple("Params", "n k w delta H")


# ============================================================
# Random oracles (Section 5: SHA3-256 with a one-byte prefix
# so that h and O are independent functions)
# ============================================================

def h(data):
    """h : {0,1}* -> {0,1}*"""
    return hashlib.sha3_256(b"\x00" + data).digest()


def O(data):
    """O : {0,1}* -> {0,1,2}"""
    return int.from_bytes(hashlib.sha3_256(b"\x01" + data).digest(), "big") % 3


# ============================================================
# Vectors in F_2^n and permutations in S_n
# ============================================================

def random_vector(n):
    """u <-$ F_2^n"""
    return VectorSpace(F, n)([secrets.randbits(1) for _ in range(n)])


def random_permutation(n):
    """sigma <-$ S_n via Durstenfeld shuffle (Algorithm 7).

    Algorithm 7 as printed draws `target` from {0..n-1} on every step,
    which is not uniform; Durstenfeld's original draws from {0..n-1-i}.
    """
    sigma = list(range(n))
    for i in range(n):
        last = n - 1 - i
        target = secrets.randbelow(last + 1)
        sigma[target], sigma[last] = sigma[last], sigma[target]
    return sigma


def apply_perm(sigma, v):
    """sigma(v)_j = v_{sigma[j]}"""
    bits = list(map(int, v))
    return VectorSpace(F, len(bits))([bits[j] for j in sigma])


# ============================================================
# Byte encodings (needed for hashing and for Sig = sig_0 || ... )
#
# Vectors are always built from Python ints through VectorSpace(F, n):
# that path is ~100x faster than coercing GF(2) elements one by one.
# ============================================================

def enc_vec(v):
    return int("".join(map(str, map(int, v))), 2).to_bytes((len(v) + 7) // 8, "big")


def dec_vec(data, n):
    return VectorSpace(F, n)([int(c) for c in bin(int.from_bytes(data, "big"))[2:].zfill(n)])


def enc_perm(sigma):
    return b"".join(int(i).to_bytes(2, "big") for i in sigma)


def dec_perm(data):
    return [int.from_bytes(data[j:j + 2], "big") for j in range(0, len(data), 2)]


# ============================================================
# System parameters & key generation
# ============================================================

def setup(level=128):
    """System parameters: n, k, w, delta and a random H in F_2^{(n-k) x n}."""
    n, k, w, delta = TABLE_3[level]
    return Params(n, k, w, delta, random_matrix(F, n - k, n))


def keygen(pp):
    # 1. Sample s in F_2^n with wt(s) = w
    s = vector(F, pp.n)
    for j in random_permutation(pp.n)[:pp.w]:
        s[j] = 1
    # 2. y = H s^T
    y = pp.H * s
    # 3. sk = s, pk = y
    return s, y


# ============================================================
# Algorithm 2: Signature generation
# ============================================================

def sign(sk, m, pp):
    s, H, n = sk, pp.H, pp.n
    sigs = []
    for i in range(pp.delta):                                   # 1
        u = random_vector(n)                                    # 2
        sigma = random_permutation(n)                           # 3
        c0 = h(enc_perm(sigma) + enc_vec(H * u))                # 4
        c1 = enc_vec(apply_perm(sigma, u))                      # 5  (unhashed, as printed)
        c2 = h(enc_vec(apply_perm(sigma, u + s)))               # 6
        c = c0 + c1 + c2                                        # 7
        b = O(m + c)                                            # 8  (per-round challenge, as printed)
        if b == 0:                                              # 9
            rsp = enc_perm(sigma) + enc_vec(u)
        elif b == 1:
            rsp = enc_perm(sigma) + enc_vec(u + s)
        else:
            rsp = enc_vec(apply_perm(sigma, u)) + enc_vec(apply_perm(sigma, s))
        sigs.append(c + rsp)                                    # 10
    return b"".join(sigs)                                       # 12-13


# ============================================================
# Signature verification
# ============================================================

def verify(pk, m, sig, pp):
    y, H, n = pk, pp.H, pp.n
    Lh, Lv, Lp = 32, (n + 7) // 8, 2 * n
    pos = 0

    def take(length):
        nonlocal pos
        if pos + length > len(sig):
            raise ValueError("truncated signature")
        pos += length
        return sig[pos - length:pos]

    try:
        for i in range(pp.delta):
            c = take(Lh + Lv + Lh)
            c0, c1, c2 = c[:Lh], c[Lh:Lh + Lv], c[Lh + Lv:]
            b = O(m + c)

            if b == 2:
                sigma_u, sigma_s = dec_vec(take(Lv), n), dec_vec(take(Lv), n)
                ok = (c1 == enc_vec(sigma_u)
                      and c2 == h(enc_vec(sigma_u + sigma_s))
                      and sigma_s.hamming_weight() == pp.w)
            else:
                sigma, z = dec_perm(take(Lp)), dec_vec(take(Lv), n)
                if sorted(sigma) != list(range(n)):
                    return False
                if b == 0:   # z = u
                    ok = (c0 == h(enc_perm(sigma) + enc_vec(H * z))
                          and c1 == enc_vec(apply_perm(sigma, z)))
                else:        # z = u + s
                    ok = (c0 == h(enc_perm(sigma) + enc_vec(H * z + y))
                          and c2 == h(enc_vec(apply_perm(sigma, z))))
            if not ok:
                return False
    except ValueError:
        return False
    return pos == len(sig)


# ============================================================
# Demo
# ============================================================

n = 10
p = random_permutation(n)
u = random_vector(n)                                    # 2

print(f"{p=}")
print(f"{u=}")
print(enc_perm(p))
print(enc_vec(u))
print(enc_perm(p) + enc_vec(u))
#print(apply_perm(p, u))

# level = int(sys.argv[1]) if len(sys.argv) > 1 else 128
# pp = setup(level)
# print(f"{level}-bit level: n={pp.n} k={pp.k} w={pp.w} delta={pp.delta}")
#
# t = time.perf_counter(); sk, pk = keygen(pp); t_kg = time.perf_counter() - t
# m = b"post-quantum hello"
# t = time.perf_counter(); sig = sign(sk, m, pp); t_sg = time.perf_counter() - t
# t = time.perf_counter(); ok = verify(pk, m, sig, pp); t_vf = time.perf_counter() - t
#
# print(f"keygen {t_kg * 1e3:.1f} ms | sign {t_sg * 1e3:.1f} ms | verify {t_vf * 1e3:.1f} ms")
# print(f"wt(s) = {sk.hamming_weight()}, |Sig| = {float(len(sig) / 1000):.1f} kB")
# print("valid signature      :", ok)
#
# tampered = bytearray(sig); tampered[len(sig) // 2] ^^= 1
# _, other_pk = keygen(pp)
# print("wrong message        :", verify(pk, b"post-quantum hellO", sig, pp))
# print("flipped bit in Sig   :", verify(pk, m, bytes(tampered), pp))
# print("wrong public key     :", verify(other_pk, m, sig, pp))
# print("truncated Sig        :", verify(pk, m, sig[:-1], pp))
