---
created: 2025-11-25T12:56
updated: 2026-02-11T15:39
---
# Mathematical Foundations for Cryptography — Complete Question Preparation

This document prepares you for questions across three interconnected topics:
- **Part I**: Polynomials, Rings, and Fields
- **Part II**: Quadratic Residues (Legendre & Jacobi Symbols)
- **Part III**: Lagrange Interpolation and Secret Sharing

---

# PART I: Polynomials, Rings, and Fields

## Foundational Polynomial Questions

**Basic Definitions**

1. What distinguishes a polynomial from a regular function?
	One could consider that polynomials are a sub-set of regular functions. While polynomials are only on the form of variables with non-negative integer exponents; functions can take any shape that describe a mathematical relationship between different variables.
2. Why is the degree of the zero polynomial defined as -∞?
    This is set as a convention, to satisfy situations like on Euclidean division: where dividing a polynomial $A$ by a polynomial $B\neq 0$ would returns a reminder $R$, and it should satisfy $\deg(R) < \deg(B)$; so if we have $\deg(R) = -\inf$ this will make that inequality true in cases where the division is exact ($R=0$).
3. What set must coefficients belong to, and why does it matter?
    Coefficients should belong to a ring, to ensure closure under addition and multiplication. 
4. Can two different polynomials represent the same function over a [[finite_field|Galois field]]?
	
5. What's the difference between a polynomial and its evaluation at a point?

**Polynomial Arithmetic**

6. Why can't we say a(x) < b(x) for polynomials, but we can compare degrees?
7. Walk through polynomial addition in Z₂ — why does x + x = 0?
8. Why does subtraction equal addition when working in Z₂?
9. How do you multiply two polynomials in column form?
10. What's the degree of the product of two polynomials?

**Division Algorithm**

11. State the division theorem for polynomials — Existence and uniqueness of q(x), r(x)
12. Why must deg(r) < deg(b) in polynomial division?
13. Walk through long division for polynomials step by step
14. What's the difference between the "regular method" and "long division" presentation?
15. When is a(x) divisible by b(x)?

**Modular Polynomial Arithmetic**

16. What does a(x) mod m(x) mean?
17. How is polynomial congruence defined: a(x) ≡ b(x) (mod m(x))?
18. What role does the reduction polynomial play?
19. Why do we need GCD for polynomials?
20. When does a polynomial have a multiplicative inverse mod m(x)?

**Extended Euclidean Algorithm**

21. How does Extended Euclidean Algorithm work for polynomials?
22. Walk through finding the inverse of x² + x + 1 mod (x³ + x + 1)
23. What does it mean when the algorithm returns r ≠ 1?
24. Why can we ignore k_i(x) when only finding the inverse?

## Ring Theory Questions

**Ring Axioms**

25. List all nine axioms required for a ring — Closure, associativity, identities, inverses, distributivity
26. Which axioms define the additive group (R, +)?
27. Why doesn't a ring require multiplicative inverses for all elements?
28. What is the multiplicative group of a ring?
29. Give three examples of rings and identify their multiplicative groups — Z, Q, Zₙ

**Ring Properties**

30. What is the order of a ring?
31. What is the characteristic of a ring?
32. Why is char(Z) = char(Q) = 0?
33. What is char(Zₙ)?
34. What is a polynomial ring R[x]?

## Field Theory Questions

**Field Definition**

35. What additional axiom distinguishes a field from a ring?
36. Why is the multiplicative group of a field all elements except 0?
37. Is Z a field? Why or why not?
38. Why is Zₚ a field when p is prime?
39. Why is Z₆ not a field?

**Finite Fields (Galois Fields)**

40. What orders can finite fields have?
41. Why doesn't GF(12) exist?
42. What's the difference between a prime field and an extension field?
43. Why is GF(16) ≠ Z₁₆?
44. What is a primitive element α?

**Building Extension Fields**

45. What is a primitive polynomial p(x)?
46. How do you use p(α) = 0 to reduce higher powers of α?
47. Walk through building GF(4) with p(x) = x² + x + 1 — Four elements: 0, 1, α, α+1
48. Walk through building GF(16) with p(x) = x⁴ + x + 1 — 16 elements, cycle at α¹⁵ = 1
49. Why do we stop when α^k = 1?
50. What are the three representations of field elements?

**Field Operations**

51. How does addition work in extension fields?
52. How does multiplication work in extension fields?
53. Why is the vector form useful for computers?
54. How is GF(256) used in AES?
55. What makes a polynomial "irreducible"?

## Cryptographic Application Questions

**Why Polynomials in Cryptography?**

56. Name three areas of cryptography that use polynomials — Block ciphers (AES), error correction, post-quantum
57. How do Reed-Solomon codes use polynomial arithmetic?
58. Why did block ciphers shift to polynomial-based designs after DES?
59. What's the role of polynomials in post-quantum cryptography?
60. How are polynomials used to analyze stream ciphers?

---

# PART II: Quadratic Residues — Legendre & Jacobi Symbols

## Quadratic Residue Fundamentals

**Basic Definitions**

61. What makes a number a quadratic residue mod n?
62. What's the condition gcd(a,n) = 1 about?
63. Define Qₙ and Q̄ₙ
64. For prime p > 2, how many quadratic residues exist mod p?
65. For n = p·q (distinct primes), when is a ∈ Qₙ?

**Counting Residues**

66. Why is |Qₚ| = |Q̄ₚ| = (p-1)/2?
67. How many quadratic residues exist mod n = p·q?
68. Why is the formula for composite n multiplicative?
69. What's special about the quadratic residuosity problem for RSA moduli?

## Legendre Symbol

**Definition & Basic Properties**

70. Define the Legendre symbol (a/p) for prime p > 2 — Returns 0, 1, or -1 based on residuosity
71. What does (a/p) = 0 mean?
72. What does (a/p) = 1 mean?
73. What does (a/p) = -1 mean?
74. Why is the Legendre symbol only defined for odd primes?

**Euler's Criterion**

75. State Euler's criterion for the Legendre symbol — (a/p) ≡ a^((p-1)/2) (mod p)
76. How do you compute (a/p) using Euler's criterion? — Calculate a^((p-1)/2) mod p
77. Why does result p-1 correspond to -1? — p-1 ≡ -1 (mod p)
78. What's the computational complexity of Euler's criterion? — O(log p) using fast exponentiation
79. Prove (1/p) = 1 using Euler's criterion — 1^((p-1)/2) = 1

**Special Values**

80. When is -1 a quadratic residue mod p? — When p ≡ 1 (mod 4)
81. When is 2 a quadratic residue mod p? — When p ≡ 1 or 7 (mod 8)
82. Derive the formula (-1/p) = (-1)^((p-1)/2) — Euler's criterion application
83. Derive the formula (2/p) = (-1)^((p²-1)/8)
84. Calculate (-1/7) and verify — 7 ≡ 3 (mod 4), so (-1/7) = -1

**Multiplicative Property**

85. Prove (ab/p) = (a/p)·(b/p) — Follows from Euler's criterion
86. Why does this make computation easier?
87. If a ≡ b (mod p), why is (a/p) = (b/p)?

**Quadratic Reciprocity**

88. State the Law of Quadratic Reciprocity — (p/q) = (q/p)·(-1)^((p-1)(q-1)/4)
89. When does (p/q) = -(q/p)? — When both p ≡ q ≡ 3 (mod 4)
90. When does (p/q) = (q/p)? — Otherwise (at least one is 1 mod 4)
91. Why is quadratic reciprocity useful for computation? — Allows "flipping" to smaller numbers
92. Who proved quadratic reciprocity? — Gauss (first complete proof)

## Jacobi Symbol

**Definition & Generalization**

93. How is the Jacobi symbol (a/n) defined for composite n?
94. What's the key difference from Legendre symbol? — Doesn't directly indicate quadratic residuosity
95. Why can (a/n) = 1 even when a is not a quadratic residue mod n? — Product of -1's can equal 1
96. What does (a/n) = 0 indicate? — gcd(a,n) ≠ 1
97. Is Legendre symbol a special case of Jacobi? — Yes, when n is prime

**Jacobi Symbol Properties**

98. State the multiplicativity properties — (ab/n) = (a/n)(b/n) and (a/mn) = (a/m)(a/n)
99. Does Euler's criterion hold for Jacobi symbol? — No! This is critical
100. State (-1/n) for odd n — Equals (-1)^((n-1)/2), depends on n mod 4
101. State (2/n) for odd n — Equals (-1)^((n²-1)/8), depends on n mod 8
102. State quadratic reciprocity for Jacobi symbols — Same formula, works for any odd m,n ≥ 3

**Jacobi Symbol Calculation Algorithm**

103. Describe the iterative algorithm structure — Reduce, flip, repeat until trivial
104. What's the role of factoring out powers of 2? — Handle (2/n) separately
105. How does the algorithm resemble Euclidean algorithm?
106. Walk through calculating (a/n) using the table method — Show i, nᵢ, aᵢ, eᵢ, a'ᵢ, Sᵢ, Tᵢ columns
107. When does the algorithm terminate with 0? — When aₖ = 0
108. When does the algorithm terminate with ±1? — When a'ₖ = 1

**Computational Considerations**

109. What's the complexity of computing Jacobi symbol? — O(log² n), like GCD
110. Why is Jacobi faster than factoring n and computing Legendre symbols? — Doesn't require factorization
111. Why is this important for primality testing?
112. Can you determine quadratic residuosity from Jacobi symbol alone? — No, need factorization

## Cryptographic Applications

**Quadratic Residuosity Assumption**

113. What is the Quadratic Residuosity Assumption (QRA)?
114. How does Goldwasser-Micali encryption use QRA?
115. Why is QRA believed hard for RSA moduli? — Equivalent to factoring (essentially)
116. How does Blum-Blum-Shub generator use quadratic residues? — x_{i+1} = x_i² mod n

---

# PART III: Lagrange Interpolation and Secret Sharing

## Interpolation Fundamentals

**The Interpolation Problem**

117. State the interpolation problem precisely — Given k+1 points, find polynomial of degree ≤ k
118. Why do we need exactly k+1 points for a degree-k polynomial?
119. What's the difference between evaluation and interpolation? — Forward vs. inverse problem
120. Is the interpolating polynomial unique? — Yes, for given points with distinct x-values
121. What happens with fewer than k+1 points? — Infinitely many solutions (underdetermined)

**Lagrange Basis Polynomials**

122. Write the formula for Λᵢ(x) — Product of (x-xⱼ)/(xᵢ-xⱼ) for j ≠ i
123. What is Λᵢ(xᵢ)?
124. What is Λᵢ(xⱼ) for j ≠ i?
125. Why are these called "basis" polynomials?
126. What's the degree of each Λᵢ(x)? — Exactly k (product of k linear terms)

**The Lagrange Formula**

127. Write the complete Lagrange interpolation formula — f(x) = Σ yᵢ · Λᵢ(x)
128. Why does this formula work? — At each xᵢ, only the yᵢ term survives
129. What's the computational complexity? — O(k²) for evaluation at one point
130. How can you optimize if only f(0) is needed? — Precompute Λᵢ(0) values
131. What are alternatives to Lagrange interpolation? — Newton form, solving linear system

## Secret Sharing Concepts

**The Problem**

132. What cryptographic problem does secret sharing solve? — Distribute trust, no single point of failure
133. What's the difference between (1,n), (t,n), and (n,n) schemes? — Any one, any t, or all n required
134. Give a real-world scenario requiring (3,5) secret sharing — Corporate signing keys, board decisions
135. Why not just give everyone a copy of the secret?
136. Why not split the secret into pieces?

**Threshold Schemes**

137. Define a (t,n)-threshold scheme precisely — Any t of n shares reconstruct; t-1 shares reveal nothing
138. What's the relationship between t and polynomial degree? — Degree = t-1
139. Why can ANY t participants reconstruct?
140. What's information-theoretic security? — No computational assumptions, truly impossible to break

## Shamir's Secret Sharing

**Share Generation**

141. Walk through Shamir's share generation algorithm — Choose random polynomial, evaluate at 1,2,...,n
142. Why must p be prime and larger than s? — Need field arithmetic; s must be valid element
143. Where is the secret hidden in the polynomial? — Constant term a₀ = s
144. Why are coefficients a₁,...,a_{t-1} random? — Security: hide the polynomial's structure
145. What does participant i receive as their share? — Pair (xᵢ, yᵢ) = (i, f(i))
146. Which part of the share is public vs. secret? — xᵢ public (ID), yᵢ secret

**Secret Reconstruction**

147. How do t participants reconstruct the secret? — Lagrange interpolation, evaluate at x=0
148. Why evaluate at x=0? — That's where s = f(0) = a₀
149. Why must division be done mod p? — Working in Zₚ, need modular inverse
150. How do you compute (xᵢ - xⱼ)⁻¹ mod p?
151. What if someone provides a wrong share? — Reconstruction gives wrong secret (no error detection)

**Security Analysis**

152. Prove that t-1 shares give zero information about s — Any value of s consistent with t-1 points
153. What's the information-theoretic argument?
154. Does having t-1 shares help at all? — No advantage over having zero shares
155. What if the dealer is malicious? — Can give inconsistent shares (motivation for VSS)
156. What if shares are reused for multiple secrets? — Potential correlation attacks

## Implementation Considerations

**Practical Issues**

157. What if the secret is larger than p? — Split into chunks, share each separately
158. How should random coefficients be generated? — Cryptographically secure RNG
159. What's the share size compared to secret size? — Each share is same size as secret
160. How do you handle secrets that are exactly 0? — Works fine, f(0) = 0 is valid
161. What if someone loses their share? — Can't reconstruct unless t others remain

**Modular Arithmetic Pitfalls**

162. Why can't you use regular division in reconstruction? — Must use modular inverse
163. What happens if you accidentally use integer division? — Wrong result, not in Zₚ
164. How do you verify reconstruction was correct? — Reconstruct full polynomial, check consistency
165. What if p isn't prime? — Division may fail (some elements not invertible)

## Variations and Extensions

**Verifiable Secret Sharing (VSS)**

166. What problem does VSS solve? — Detect cheating dealer or participants
167. How does Feldman VSS work? — Commitments to coefficients using discrete log
168. How does Pedersen VSS work? — Uses Pedersen commitments, information-theoretic hiding
169. What's the tradeoff with VSS? — Added computation and communication

**Advanced Schemes**

170. What is proactive secret sharing? — Refresh shares periodically without changing secret
171. What is distributed key generation (DKG)? — Generate shared secret without trusted dealer
172. What are hierarchical access structures? — Different groups need different thresholds
173. How does secret sharing relate to MPC? — Foundation for multi-party computation
174. What is threshold cryptography? — Signing/decryption requires t of n parties

---

# Cross-Topic Connection Questions

These questions span multiple topics and test integrated understanding.

**Polynomials ↔ Secret Sharing**

175. Why is working over a field (not just a ring) essential for Shamir's scheme? — Need division for Lagrange formula
176. How does polynomial degree connect to security threshold? — Degree t-1 means t points determine polynomial
177. Could you do secret sharing over GF(2⁸) instead of Zₚ? — Yes, common in implementations
178. How does Reed-Solomon error correction relate to secret sharing? — Same polynomial math, different application

**Finite Fields ↔ Secret Sharing**

179. Why use GF(2⁸) = GF(256) for byte-oriented secret sharing? — Matches computer byte structure
180. How do field operations differ when using extension fields? — Polynomial arithmetic with reduction
181. What's the advantage of prime fields vs. extension fields? — Prime fields simpler; extension fields match data sizes

**Quadratic Residues ↔ General Crypto**

182. How does QR/QNR structure relate to cryptographic hardness? — Distinguishing requires factoring
183. Why is Jacobi symbol computable but residuosity hard? — Jacobi doesn't need factorization
184. How do Legendre symbols appear in elliptic curve point counting? — Determine if x-coordinate yields valid point

**Rings/Fields ↔ Cryptographic Design**

185. Why do cryptographers prefer working in fields? — All non-zero elements invertible
186. How does field characteristic affect cryptographic security? — Char 2 vulnerable to certain attacks
187. Why is GF(2^128) common in authenticated encryption? — Matches block size, efficient in hardware

---

# Likely Conversation Flows

## For a Thesis Defense or Technical Interview

**Opening (5-10 min)**: Conceptual questions
- "Explain [topic] to someone without math background"
- "Why does this matter for cryptography?"
- "What problem does this solve?"

**Middle (20-30 min)**: Technical depth
- Walk through specific algorithms
- "What if we changed X?" hypotheticals
- Security property proofs
- Edge cases and error handling

**Closing (5-10 min)**: Connections and applications
- Real-world usage
- Extensions and related work
- Limitations and open problems

## For a Course Exam

Expect a mix of:
- Definitions (state precisely)
- Computations (work through examples)
- Proofs (short arguments, not full formality)
- Applications (why this matters)

---

# Wildcards to Prepare For

**Historical/Attribution**
- "Who invented Shamir's Secret Sharing?" — Adi Shamir, 1979
- "Who else discovered secret sharing independently?" — George Blakley (geometric approach)
- "Who first stated quadratic reciprocity?" — Euler conjectured, Gauss proved
- "Who are Galois fields named after?" — Évariste Galois (French mathematician)

**Comparison Requests**
- "Compare Lagrange vs. Newton interpolation"
- "Compare Shamir vs. Blakley secret sharing"
- "Compare Legendre vs. Jacobi symbols"
- "Compare prime fields vs. extension fields"

**Implementation Gotchas**
- "Show me code that implements this incorrectly"
- "What's the most common implementation bug?"
- "How would you test an implementation?"

**Security Edge Cases**
- "What if the RNG is weak?"
- "What if shares are transmitted insecurely?"
- "What side-channels exist?"

**Current Research**
- "How does post-quantum crypto use these ideas?"
- "What are open problems in this area?"
- "How does this connect to blockchain/cryptocurrency?"

---

# Quick Reference: Key Formulas

**Lagrange Interpolation**
$$f(x) = \sum_{i=1}^{k+1} y_i \cdot \Lambda_i(x), \quad \Lambda_i(x) = \prod_{j \neq i} \frac{x - x_j}{x_i - x_j}$$

**Legendre Symbol (Euler's Criterion)**
$$\left(\frac{a}{p}\right) \equiv a^{\frac{p-1}{2}} \pmod{p}$$

**Quadratic Reciprocity**
$$\left(\frac{p}{q}\right) = \left(\frac{q}{p}\right) \cdot (-1)^{\frac{(p-1)(q-1)}{4}}$$

**Jacobi Symbol**
$$\left(\frac{a}{n}\right) = \left(\frac{a}{p_1}\right)^{e_1} \cdot \left(\frac{a}{p_2}\right)^{e_2} \cdots \left(\frac{a}{p_k}\right)^{e_k}$$

**Field Existence**
$$GF(q) \text{ exists} \iff q = p^m \text{ for prime } p, \text{ positive integer } m$$
