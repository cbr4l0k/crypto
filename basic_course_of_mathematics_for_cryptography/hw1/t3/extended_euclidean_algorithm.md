---
title: Extended Euclidean Algorithm
status: draft
priority: low
created: 2025-09-15T16:55
updated: 2026-02-11T15:39
resource: https://cryptohack.org/courses/modular/egcd/
tags:
  - s/online
  - c/selfstudy
  - t/math
  - p/cryptohack
---
In one sentence: Is a really efficient way to find $u,v$  such that $a\times u + b\times v = gcd(a,b)$  

![[extended_euclidean_algorithm 2025-11-14 15.29.41.excalidraw]]

THIS IS REALLY COOL... IT WORKS FOR POLYNOMIALS in $\mathbb{Z}_p[x]$ 

![[Pasted image 20251114125241.png]]


# The algorithm

To work on the actual algorithm, is necesary to understand the [[division_algorithm_for_integers|division algorithm for integer]] as an alternative representation of **divisions with reminder**. 

```handwritten-ink
{
	"versionAtEmbed": "0.3.4",
	"filepath": "98xResources/Ink/Writing/2025.9.16 - 15.23pm.writing"
}
```
The euclidean algorithm consist on applying this technique until the reminder is zero.


```handwritten-ink
{
	"versionAtEmbed": "0.3.4",
	"filepath": "98xResources/Ink/Writing/2025.9.16 - 15.33pm.writing"
}
```
Other related **BUT REALLY RELEVANT** statement is that if $GCD(a,b)=r\rightarrow \exists p,q\in\mathbb{Z}$:
$$(p\times a)+(s\times b)= r$$
**Example**

$$
\begin{align}
	gcd(81&,57)=\dots\\
	81 &= 1\times57 + 24\\
	57 &= 2\times24 + 9\\
	24 &= 2\times9 + 6\\
	 9 &= 1\times6 + \mathbf{3}\\ 
	 6 &= 2\times3 + 0
	 \\\\
	 &\rightarrow
	 \\\\
	 \mathbf{3} &= 9 - 1(6)\\
	 3 &= 9 - 1(24 - 2(9))\\
	 3 &= 3(57) - 7(24) \\
	 3 &= - 7(81) + 10(57) \\
	 \\\\
	      &p=-7\ \  \&\ \  s=10
\end{align}
$$
# The extended Euclidean Algorithm for finding the inverse of a number $mod\ n$ 


```handwritten-ink
{
	"versionAtEmbed": "0.3.4",
	"filepath": "98xResources/Ink/Writing/2025.9.17 - 11.33am.writing"
}
```
For example:



```handdrawn-ink
{
	"versionAtEmbed": "0.3.4",
	"filepath": "98xResources/Ink/Drawing/2025.9.17 - 11.55am.drawing",
	"width": 528,
	"aspectRatio": 1.170731707317073
}
```

Code:

```python
def extended_gcd(a: int, b: int) -> tuple[int, int, int]:
    if a == 0:
        return b, 0, 1
    gcd, x1, y1 = extended_gcd(b % a, a)
    x = y1 - (b // a) * x1
    y = x1
    return gcd, x, y


print(extended_gcd(15,26)) # -> (1, 7, -4)
```
