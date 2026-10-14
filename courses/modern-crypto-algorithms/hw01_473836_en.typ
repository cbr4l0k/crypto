#set page(paper: "a4", margin: (x: 2.4cm, y: 2.2cm))
#set text(size: 11pt, lang: "en")
#set text(size: 11pt, lang: "en", font: "FiraCode Nerd Font", hyphenate: false)
#set par(justify: true, leading: 0.65em)
#set heading(numbering: none)
#show math.equation: set text(font: "Fira Math")

#import "@preview/codly:1.3.0": *
#import "@preview/codly-languages:0.1.10": *

#show: codly-init.with()

#let langs = codly-languages
#langs.insert("sage", (
  name: "sage",
  icon: [],
  color: rgb("#3572A5"),
))

#codly(
  languages: langs,
  aliases: (
    sage: "py",
  ),

  zebra-fill: none,
  fill: luma(250),
  stroke: 0.5pt + luma(210),
  radius: 4pt,
  inset: 0.45em,
  display-icon: true,
  breakable: true,
)


#align(center)[
  #text(size: 18pt)[Homework]

  #v(0.25em)
  #text(size: 14pt)[Information Security Protocols]

  #v(0.2em)
  #text(size: 14pt)[for Cyber-Physical Systems]

  #v(2.5cm)

  #block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
    #align(left)[
      #strong[Примечание.] Задания домашней работы были переведены на английский язык с использованием больших языковых моделей (ChatGPT 5.5). Решения были подготовлены на английском языке, после чего будут переведены обратно на русский язык для сдачи. Все соответствующие материалы будут включены в документ.

      #strong[Note.] The homework assignments were translated into English
      using large language models (ChatGPT 5.5). The solutions were prepared in English and will then be translated back into Russian for submission. All relevant materials will be included in the document.
    ]
  ]
]


#v(2.5cm)

Solutions must be submitted in PDF format to
#link("mailto:isnitkin@itmo.ru")[isnitkin\@itmo.ru].

#show link: set text(fill: rgb("#0645AD"))
#show link: underline

The submission deadline is 23:59 on 17.05.2026.


= Rules for completing the assignment

+ The homework assignment must be completed independently by the student.
+ The work must contain detailed solutions for all problems. Calculations must be performed by hand. Answers without solutions and explanations will not be graded. The solution must be readable and neatly formatted.
+ The solution must use standard notation. All notation, except for standard notation and notation contained in the problem statement, must be explicitly introduced when presenting the solution.
+ Plagiarism, copying, appropriation of someone else's work, and direct use of results obtained with the help of generative artificial intelligence are prohibited. Solutions that violate this rule will not be graded.

#pagebreak()

= Problem 1. Factoring for children. (1 point)

1. Let $N = 293693171$. Suppose it is also known that

$ 29550^2 eq.triple 24073^2 ("mod" N)  $

Factor $N$ using this information.

#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
#strong[Solution:]

Let $a=29550$ and $b=24073$. Then $a^2 - b^2 eq.triple 0 " (mod N)"$, which factors as:

$ (a-b)(a+b) eq.triple 0 " (mod N)" $

In $ZZ_N$, neither factor needs to be $0 mod N$ on its own; the product just needs to be a multiple of $N$. So the factors of $N$ come from $gcd(a plus.minus b, N)$:

$
 (29550-24073)(29550+24073) &= (5477)(53623) \
 &= gcd(a-b,N) dot gcd(a+b,N)\
 &= 293693171\
 &= N
$

Therefore, $N$ would be factor as $N=5477 dot 53623$.
]


2. Let $N = 1307 dot 95107$. Find $x$ and $y$ such that:

$ x^2 eq.triple y^2 ("mod" N)";  but,  "x eq.triple.not y ("mod" N) $

#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
  #strong[Solution:]

  Since $N=p dot q$, we need $(a-b)(a+b) = N$. One way to do this (from
  a similar intuition as the previous exercise) is to set:

  $
  (a-b) eq.triple p space ("mod" N)\
  (a+b) eq.triple q space ("mod" N)\
  $

  From the first equation, $a eq.triple b+p$. Substituting into the second:

  $
  2b+p &eq.triple q space ("mod" N)\
  b &eq.triple (q - p) dot 2^"-1" space ("mod" N)\
  b &eq.triple 46900 space ("mod" N)\
  $

  Then:

  $
  a &eq.triple p + 46900 space ("mod" N)\
  a &eq.triple 48207 space ("mod" N)\
  $

  And *just to check* that my algebra was right:



```sage
  power_mod(b,2,N)                      # out: 86427567
  power_mod(a,2,N)                      # out: 86427567
  power_mod(a,2,N) == power_mod(b,2,N)  # out: True
```
]

#pagebreak(weak: true)

= Problem 2. Poor RSA configuration. (3 points)

Yuri is an information security specialist at a large company. He installed an RSA cryptosystem for $n$ employees. Before the installation, he wrote $k$ prime numbers for $n$ users onto a flash drive, where $k < 2n$, and then performed the configuration.

Yuri is a fairly competent specialist, and during the configuration he took into account that the RSA cryptosystem requires the modulus $N$ to be the product of two distinct prime numbers, and that the public key $(e, N)$ must be different for every user of the system. Nevertheless, Yuri made a mistake.

The adversary Eve, who is not an employee of the organization, chooses a user $u$ uniformly at random. Find the probability that Eve will be able to factor user $u$'s number.

_The probability calculation must be carried out for the specific set of employees' public keys._


#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
  #strong[Solution:]

  The vulnerability here is the
  #link("http://www.loyalty.org/~schoen/rsa/")[common factor attack];.
  If two users share a prime factor in their moduli, computing $gcd(N_i,
  N_j)$ immediately reveals it. From there, the second factor follows by
  division, and the private key is reconstructed from $(p, q, phi(N), e)$
  without any further effort.

  Before deriving the probability, it helps to look at a small example.
  For $n = 5$ users with the prime pool $P = {A,B,C,D,E,F,G,H,I}$,
  $abs(P) = 2n - 1 = 9$ (the maximum allowed by $k < 2n$):

  #columns(2)[

  In this configuration only $N_1$ and $N_5$ are exposed: they share the
  prime $A$, so a single $gcd$ breaks both. This is the best case — one
  collision, two victims.

  #colbreak()

  $
  &N_1 = A dot B \
  &N_2 = C dot D \
  &N_3 = E dot F \
  &N_4 = G dot H \
  &N_5 = I dot A && (#footnote[Prime repeated due to exhausted pool.])
  $

  ]

  The worst case is the other extreme — all moduli built around the same
  prime:

  #columns(2)[

  $
  N_1 = A dot B \
  N_2 = A dot C \
  N_3 = A dot D \
  N_4 = A dot E \
  N_5 = A dot F
  $

  #colbreak()

  Here every user is vulnerable. A single $gcd$ against any pair exposes
  $A$, and from there all five moduli factor immediately.

  ]

  Since each key generation produces a different collision pattern, the
  probability depends on how many users end up affected. The boundary cases
  bound the range:

  #underline[Best case:] One prime is reused across exactly two moduli.
  Eve picks a random user, and exactly two of the $n$ users are vulnerable:

  $ P("Eve factors" N_u) = 2/n $

  #underline[Worst case:] One prime appears in every modulus. All users
  are exposed:

  $ P("Eve factors" N_u) = 1 $

  #underline[General case:] For any collision pattern where $j$ users
  share at least one prime factor with another user:

  $
  xi = abs({ i : exists j != i " such that " 1 < gcd(N_i, N_j) < N_i })
  space \
  P("Eve factors" N_u) = xi/n
  $

  #strong[Note:] For $n = 1$ the constraint $k < 2$ forces $k = 1$, which
  is not enough to construct an RSA modulus. The scheme cannot be
  instantiated at all.

  In the instructions is stated to actually use a set of public keys, but
  there's no instruction in where to find this set. Therefore I ended up
  using the set found in
  #link("http://www.loyalty.org/~schoen/rsa/challenge.zip")[this link]. The
  following is the code for my solution:


  ```python
from Crypto.PublicKey import RSA
from math import gcd
keys = {}
n = 100
for i in range(1, n+1):
    with open(f"{i}.pem", "r") as f:
        pem = f.read()
        keys[i] = RSA.import_key(pem)
vulnerable = {}
for i in range(1, n+1):
    for j in range(i + 1, n+1):
        p = gcd(keys[i].n, keys[j].n)
        if p > 1:
            vulnerable[i] = p
            vulnerable[j] = p
xi = len(vulnerable)
print(f"P(Eve factors N_u) = {xi}/{n} = {len(vulnerable) / n}")
for i, p in vulnerable.items():
    key = keys[i]
    q = key.n // p
    phi = (p - 1) * (q - 1)
    d = pow(key.e, -1, phi)
    cracked_key = RSA.construct((key.n, key.e, d, p, q))
    with open(f"{i}_cracked.pem", "wb") as f:
        data = cracked_key.export_key()
        f.write(data)
  ```
  And after running the script, we get a probability of $ P("Eve factors"
  N_u) = 0.12 $


#figure(
image("./assets/output_run.png", width: 80%),
)

]

#pagebreak()

= Problem 3. Dangerous homomorphism. (2 points)

An ElGamal scheme is given with public key $(y, g, p) = (785, 1706, 2441)$.

It is known that:

$ c = "Enc"(m), quad m = 97, quad c = (1669, 239) $

$ c_1 = "Enc"(m_1), quad m_1 = 2230, quad c_1 = (564, 1040) $

Find $m'$, given that $m' = "Dec"(c')$ and $c' = (1732, 1567)$.


#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
  #strong[Solution:]

  Organizing what we know:

  $
  &x_1=97, &k_e_1=1669, &y_1 = 239 \
  &x_2=2230, &k_e_2= 564, &y_2 = 1040 \
  &x_3= space ? space, &k_e_3= 1732, &y_3 = 1567 \
  $

  Where $x_j$ is the $j$-th plaintext, $k_e_j$ the ephemeral key component,
  and $y_j$ the ciphertext component.

  In decryption form, the two known pairs give:

  $
  239  &eq.triple (1669)^d dot 97   " (mod " p ")" \
  1040 &eq.triple (564)^d dot 2230  " (mod " p ")" \
  $

  The direct approach is brute-forcing $d in {1, dots, p-2}$ against both
  equations. But because of the homomorphic property of ElGamal (a feature
  not a bug most of the time), by multiplying the first equation one by the
  second one  by the inverse of the first one (division) we can solve for
  $y_3$:

  $
   1040 dot 239^"-1"  &eq.triple (564 dot 1669^"-1")^d dot (2230 dot 97^"-1") " (mod " p ")" \
   1567  &eq.triple (1732)^d dot (2313) " (mod " p ")" \
  $

  An because we know $y_3 = (k_e_3)^d dot x_3$ we can conclude that
  $x_3=2313$.


  Is relevant to mention that this is only something that is valid
  because of the already existing $x_3 = frac(x_2,x_1)$ relationship.
  Homomorphic encryptions are used for situations like federated lerning,
  when two parties need to train a model under some data, but they can't
  share the data between each other, the relationship between the points is
  kept, but the actual values are hiden from each other.
]

#pagebreak()

= Problem 4. Protocol on elliptic curves. (1 point)

Let $E$ be an elliptic curve over a prime finite field. Let $G$ also be a point on the curve that generates a sufficiently large subgroup of prime order $q$. Consider the following system.

Each user generates a private key $"sk"_i in ZZ_q$ and computes a public identifier $"PK" = "sk" dot G$. Each participant knows the relationship between a user $U$ and their public identifier $"PK"$; this information is stored in a public database.

If a user wants to contact Bob, he takes Bob's public information $(U_b,
"PK"_b)$, chooses two random numbers $r_1, r_2 in ZZ_q$, and computes

$ R_1 = r_1 G; quad R_2 = r_2 G. $

Then he computes the point $r_2 "PK"_b$, extracts its $x$-coordinate, and computes

$ s = ("sk"_i + r_1 + x) ("mod" q). $

At the final stage of the protocol, he sends the values $R_1$, $R_2$, and $s$ to Bob.

Show how Bob can identify the user who sent him these values.

#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
  #strong[Solution:]

  Say Pedro wants to send a message to Bob. He starts by generating his pair
  $(U_p, "PK"_p)$ where $"PK"_p = ["sk"_p]G$. He then picks two fresh random
  values $r_1, r_2 in ZZ_q$, computes $R_1 = [r_1]G$ and $R_2 = [r_2]G$, and
  using the coordinate map

  $ X: (x,y) -> x $

  builds $s = "sk"_p + r_1 + X([r_2]"PK"_b) space ("mod" q)$. He sends
  $(R_1, R_2, s)$ to Bob.

  Bob receives the tuple and works through the following steps.

  1. He recovers $x$ by computing $["sk"_b]R_2 = ["sk"_b][r_2]G = [r_2]"PK"_b$
     and applying $X$. He can do this because $R_2$ was built from his own
     public key and a scalar; multiplying by $"sk"_b$ undoes the blinding.

  2. Subtracting $x$ from $s$ gives:
     $ s - x eq.triple "sk"_p + r_1 space ("mod" q) $

  3. Since elliptic curve points form an abelian group $ [a]G + [b]G =
     [a+b]G $ So Bob can compute $[s-x]G = ["sk"_p + r_1]G$ without ever
     learning $"sk"_p$ directly; sending $"sk"_p$ in the clear would defeat
     the whole point.

  4. He then checks $[s-x]G$ against $"PK"_i + R_1$ for every user $i$ in
     the public database. When he finds a match, he has identified the sender.
]

#pagebreak()

= Problem 5. Degenerate coin. (3 points)

Alice and Bob developed a coin-flipping protocol:

*System parameters:* $g = 876$, $p = 809629$.

*Step 1.* Alice randomly chooses values $x in {1, 2}$ and $r: (p - 1) / 2 lt.eq r lt.eq p - 1$. Based on the chosen values, Alice forms the commitment

$ C = (x g)^r ("mod" p) $

and sends the value $C$ to Bob.

*Step 2.* Bob chooses a value $y in {1, 2}$ and sends it to Alice.

*Step 3.* Alice opens the commitment and sends Bob the values $(x, r)$.

*Step 4.* Bob checks the commitment:

$ C eq.quest (x g)^r ("mod" p). $

If $x = y$ or the check in Step 4 fails, Bob wins.

If $x eq.not y$, Alice wins.

1. Can Alice substitute the commitment and cheat Bob? If so, how?
2. Can Bob guarantee himself a win? If so, how?
3. Which properties of the commitment scheme are violated in this protocol?

#strong[Note:] Clearly, in their attempts to cheat each other, Alice and Bob may use only efficient computations.

#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
  #strong[Solution:]

  The protocol described here is an modified version of the one presented
  in #link("https://www.cs.cmu.edu/~mblum/research/pdf/coin/")[
  `Coin Flipping by Telephone`
  ], used to show how to parties can relay on a commitment (in our case $C
  = (x g)^r mod p", " x in {1,2}$) to guarantee the validity of a prediction; where one
  party makes a prediction on the outcome of an action the other party is
  going perform. For this commitment to be valid, we must ensure it is
  *binding for Alice* and *hiding from Bob*.

  #underline[Alice can cheat:]

  Alice is allowed to choose $r = p - 1 = 809628$. Then, by Fermat's
  little theorem, for both possible values of $x$:

  $
  (x g)^(p - 1) eq.triple 1 " (mod " p ")"
  $

  because neither $g$ nor $2g$ is divisible by the prime $p$. Therefore
  the same commitment

  $
  C = 1
  $

  has two valid openings:

  $
  C = (1 dot g)^(p - 1) eq.triple (2 dot g)^(p - 1) eq.triple 1
    " (mod " p ")".
  $

  So Alice sends $C=1$, waits for Bob's value $y$, and then opens the
  commitment as $x = 3 - y$ with $r=p-1$. The check passes, and since
  $x eq.not y$, Alice wins. Thus the commitment *is not binding*.

  #underline[Bob cannot always guarantee a win, but hiding is broken:]

  The concrete parameters also leak information about $x$. The value
  $g = 876$ is a generator of $ZZ_p^*$, so it is a quadratic non-residue:

  $
  g^((p - 1) / 2) eq.triple -1 " (mod " p ")".
  $

  Also,

  $
  2^((p - 1) / 2) eq.triple -1 " (mod " p ")",
  $

  hence $2g$ is a quadratic residue, because the product of two
  non-residues is a residue. Therefore:

  $
  (2g)^r eq.triple y^2 " (mod "p") always; but, "g^r eq.triple y^2 " (mod "p")"
  arrow.l.r.double.long r eq.triple 0 " (mod "2")"
  $

  Bob can compute the Legendre symbol $C^((p-1)/2) mod p$ efficiently.
  If the result is $-1$, he knows for certain that $x=1$, so he sends
  $y=1$ and wins.

  However, if $C$ is a quadratic residue, Bob cannot always distinguish
  whether it came from $x=1$ with even $r$, or from $x=2$. For example,
  the commitment $C=1$ has valid openings for both $x=1$ and $x=2$, as
  shown above. Hence Bob does not have a strategy that guarantees a win
  for every valid commitment.

  #underline[Violated properties:]

  The binding property is violated completely, because Alice can produce
  one commitment with two valid openings and choose the winning opening
  after Bob sends $y$.

  The hiding property is also violated, because Bob can efficiently learn
  partial information about $x$ from the Legendre symbol of $C$. In
  particular, a non-residue commitment proves that $x=1$.
]

#pagebreak()

#bibliography("hw01_resources.bib", full: true, style: "mla-8", title:
"Resources")
