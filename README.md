# crypto

Everything I do around cryptography: my major at ITMO, challenge platforms, and notes.

```
challenges/   cryptohack/<topic>/ (pure crypto) · hackthebox → ../../htb · pwn.college → ../../pwn.college
              (HTB and pwn.college are general security platforms with their own repos; linked here for their crypto parts)
courses/      one folder per ITMO crypto course (math-for-crypto, modern-crypto-algorithms, stego, …)
notes/        concept notes (finite fields, Legendre symbol, AES…), drawings, mont_blog
sandbox/      experiments (post-quantum: stern.sage)
```

Related repos (clone next to this one under `~/code/github.com/cbr4l0k/`):
`htb`, `pwn.college`, `latticelings`, `sumcheck-research`, `stegoooo-ImHex-Plugin`, `aes-modes-visualizer`.

Setup: `uv sync` (pwntools, pycryptodome, gmpy2, ecdsa, …). Sage scripts need SageMath.

Conventions: one folder per challenge with `solve.py` + a short `README.md` (link, idea, key trick); commit when solved;
large downloadable assets and build output (`target/`, `.venv/`) are not committed.
