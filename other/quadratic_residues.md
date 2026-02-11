---
title: Quadratic Residues
status: draft
priority: low
created: 2025-10-17T13:18
updated: 2026-02-11T15:39
resource: cryptohack
tags:
  - s/website
  - c/selfstudy
  - t/crypto
Ready: false
---
---
# Relevant stuff
- [[modular_arithmetic]] 
- Really good explanations:
	- https://www.youtube.com/watch?v=aBn7BaRxu2g
	- https://www.youtube.com/watch?v=fkTjvsJGvPE
	- https://www.youtube.com/watch?v=es5BlqFUVWM
---


**Formal definition:** Let $a,n\in \mathbb{Z}$ , with $n>0$ and [[Greatest Common Divisor|gcd]]$(a,n) = 1$. Then $a$ is said to be a **quadratic residue** modulo $n$ if:

$$
x^2\equiv\ a(\text{mod n})
$$

Otherwise, it's a quadratic **NON**-residue.

# Content
This is not trival, because not every number $mod\ n$ has a residue. 

```handwritten-ink
{
	"versionAtEmbed": "0.3.4",
	"filepath": "98xResources/Ink/Writing/2025.10.17 - 13.36pm.writing"
}
```

**REMEMBER:** 
```python
from math import gcd
[pow(a,2,n) for a in range(1,n) if gcd(i,n) == 1]
```

# Proofs

---
**Statement:** Suppose $p$ is and *odd prime* and $p\nmid a$ . Then the congruence 
$$
x^2 \equiv a\pmod{p}
$$
Has exactly $0$ or $2$ solutions $\pmod{p}$ .
**Proof:**
```handwritten-ink
{
	"versionAtEmbed": "0.3.4",
	"filepath": "98xResources/Ink/Writing/2025.10.17 - 14.21pm.writing"
}
```
---

**Statement:** Let $p$ be an odd prime. Then there are exactly $\frac{p-1}{2}$ incongruent quadratic residues and non-residues $\pmod{p}$. 
**Proof:**
![[Pasted image 20251017150749.png]]

Using [[legendre_symbol|legendre's symbol notation]], but more specifically [[eulers_criterion|euler's criterion]] 