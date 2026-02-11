---
title: Legendre Symbol
status: draft
priority: low
created: 2025-10-17T16:57
updated: 2026-02-11T15:39
resource: https://en.wikipedia.org/wiki/Legendre_symbol
tags:
  - s/wikipedia
  - c/selfstudy
  - t/crypto
aliases:
  - legendre's symbol notation
  - legendre's symbol function
Ready: false
---
In one sentence: Is the following function under the notation $(\frac{a}{b})$, and the function is:
$$
\left(\frac{a}{b}\right) = \begin{cases}
1 & \text{if a is a quadratic residue} \pmod{p} \text{ and } a\not\equiv 0 \pmod{p}, \\
-1 & \text{if a is a quadratic nonresidue } \pmod{p}, \\
0 & \text{if } a\equiv0 \pmod{p}.
\end{cases}
$$