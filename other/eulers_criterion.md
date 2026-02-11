---
title: Eulers Criterion
status: draft
priority: low
created: 2025-10-17T17:28
updated: 2026-02-11T15:39
resource: https://en.wikipedia.org/wiki/Euler%27s_criterion
tags:
  - s/wikipedia
  - c/selfstudy
  - t/crypto
aliases:
  - euler's criterion
Ready: false
---
$$
a^{\frac{p-1}{2}} = \begin{cases}
 1\pmod{p} &\text{if there's an integer x such that }x^2\equiv a\pmod{p}, \\
-1\pmod{p} &\text{if there's no such integer.}
\end{cases}
$$
It can be concisely reformulated using [[legendre_symbol|legendre's symbol function]]  as :

$$
\left(\frac{a}{p}\right) = a^{\frac{p-1}{2}}\pmod{p}
$$
# Proof

For now, only refer to the wikipedia explanation. Sorry, not in the mood.

Things to take into account:
- [[fermants_little_theorem|Fermant's little theorem]]
- [[lagranges_theorem|Lagranges Theorem]]