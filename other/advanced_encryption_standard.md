---
title: Advanced Encryption Standard
status: draft
priority: low
created: 2025-09-13T14:58
updated: 2026-02-11T15:39
resource:
  - https://www.youtube.com/watch?v=O4xNJsjtN6E
  - https://www.youtube.com/watch?v=C4ATDMIz5wc
tags:
  - s/video
  - c/selfstudy
  - t/crypto
aliases:
  - aes
  - AES
Ready: false
---
# Context
AES is a [[block_cipher|block-ciphe]]; that means, it takes a block of plain text and returns a block of the same size cipher text.

# Confusion and Diffusion
This are two really important properties to measure the how good ciphering method is. 
- Confusion means that every bit of the ciphered text, depends on many —or all— of the bits of the key.
- Diffusion is all about spreading out the statistical structure of the plaintext. In practice, it means a cipher with diffusion should workg that changing one bit on the plaintext should modify at least half of the ciphertext bits
# Parts of the algorithms
To generate an output that follows this two properties #t/aes uses 4 non trivial functions that helps making the output more secure.
- `SubBytes` This part of the algorith is a **non-linear** substitution using a 12
