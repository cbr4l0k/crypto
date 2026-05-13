#set page(paper: "a4", margin: (x: 2.4cm, y: 2.2cm))
#set text(size: 11pt, lang: "en")
#set text(size: 11pt, lang: "en", font: "FiraCode Nerd Font")
#set par(justify: true, leading: 0.65em)
#set heading(numbering: none)
#show math.equation: set text(font: "Fira Math")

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

#pagebreak()

= Problem 3. Dangerous homomorphism. (2 points)

An ElGamal scheme is given with public key $(y, g, p) = (785, 1706, 2441)$.

It is known that:

$ c = "Enc"(m), quad m = 97, quad c = (1669, 239) $

$ c_1 = "Enc"(m_1), quad m_1 = 2230, quad c_1 = (564, 1040) $

Find $m'$, given that $m' = "Dec"(c')$ and $c' = (1732, 1567)$.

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

Can Alice substitute the commitment and cheat Bob? If so, how? Can Bob guarantee himself a win? If so, how? Which properties of the commitment scheme are violated in this protocol?

Clearly, in their attempts to cheat each other, Alice and Bob may use only efficient computations.
