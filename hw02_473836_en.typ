#set page(paper: "a4", margin: (x: 2.4cm, y: 2.2cm))
#set text(size: 11pt, lang: "en", hyphenate: false)
#set par(justify: true, leading: 0.65em)
#set heading(numbering: none)

#set text(size: 11pt, lang: "en", font: "FiraCode Nerd Font", hyphenate: false)
#show math.equation: set text(font: "Fira Math", size: 10pt)

#show link: set text(fill: rgb("#0645AD"))
#show link: underline

#align(center)[
  #text(size: 18pt)[Laboratory Work]

  #v(0.25em)
  #text(size: 14pt)[Information Security Protocols]

  #v(0.2em)
  #text(size: 14pt)[for Cyber-Physical Systems]
]

#v(2.5cm)

Reports for the laboratory work must be submitted in PDF format to
#link("mailto:isnitkin@itmo.ru")[isnitkin\@itmo.ru].

The deadline for submitting reports is 23:59 on 24.05.2026.

The laboratory work must be completed independently by the student. Plagiarism,
copying, appropriation of someone else's work, and direct use of results obtained
with the help of generative artificial intelligence are prohibited.
Solutions that violate these requirements will not be graded.

For completing the tasks, it is recommended to use the SageMath computer algebra
system. The student may use other programming languages: the preferred language is
python; acceptable languages are Java, C++, and C. The use of other tools and
programming languages for completing the work is not permitted.

The program code must be readable. Intentional code obfuscation is not permitted.

After completing the tasks, a report is prepared. Report structure: title page,
goal of the work, tasks, their solutions and source code, conclusion and findings,
and list of sources used.

The laboratory work defense will be held during the practical class on 25.05.2026.
At the defense, the student must be able to explain the tasks and their solutions,
demonstrate the necessary theoretical knowledge, demonstrate the functionality of
the program code proposed in the solution, and explain any line of code in their
solution and in the task statement, if the task statement contains program code.

Tasks marked with an asterisk (\*) are additional. Extra points are awarded for
completing them, provided that the mandatory parts of the corresponding problem
are completed.

#pagebreak()

= Problem 1. Encryption is super! (1 point)

An RSA scheme is given with public key
$(e, N) = (73, 4890265281602557)$.

Decrypt $c = 115388003570327$ using the superencryption method proposed by
Simmons and Norris.

A description of the method can be found, for example, in section 5.3 at the
#link("https://dml.cz/bitstream/handle/10338.dmlcz/129130/MathSlov_38-1988-4_4.pdf")[link].


#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[

#strong[Resources:] @berkovitsFACTORINGSUPERENCYRPTION1982, @PossibleAttacksRSA2021,
@sAnswerHowFind2021, @menezesHandbookAppliedCryptography2018[chap. ~8.2.2 vii]
]
#pagebreak(weak: true)


#page(margin: 0pt, image("assets/labs/ru/pdf/01_encryption_is_super_ru.pdf", page: 1, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/01_encryption_is_super_ru.pdf", page: 2, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/01_encryption_is_super_ru.pdf", page: 3, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/01_encryption_is_super_ru.pdf", page: 4, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/01_encryption_is_super_ru.pdf", page: 5, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/01_encryption_is_super_ru.pdf", page: 6, width: 100%))


#pagebreak(weak: true)

= Problem 2. DLP for adults. (2 points)

Alice and Bob established a shared secret key using the Diffie-Hellman protocol.
The following public system parameters were used:

$ g = 3810758074 $

$ p = 45507711121 $

The values transmitted by the parties over the open communication channel are
also known:

$A = 29309341614$, where $A = g^a "mod" p$

$B = 26699295561$, where $B = g^b "mod" p$

1. Implement the Pohlig-Hellman algorithm in code and find the shared secret key
   of Alice and Bob.
2. \* Implement the Gelfond-Shanks algorithm in code and use it to find
   $log_876 1000 "mod" 809629$.
3. \* Compare the performance of the algorithms. In what case is the
   Pohlig-Hellman algorithm more efficient than the Gelfond-Shanks algorithm?
   Why?

You can familiarize yourself with the Pohlig-Hellman algorithm at the
#link("https://cacr.uwaterloo.ca/hac/about/chap3.pdf")[link].
The use of library functions that implement discrete logarithm algorithms is prohibited in the programming implementations.

#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
#strong[Solution:]
#link("https://github.com/cbr4l0k/modern_cryptographic_algorithms/blob/main/assets/labs/02_dlp_for_adults.ipynb")[
[EN]],
#link("https://github.com/cbr4l0k/modern_cryptographic_algorithms/blob/main/assets/labs/ru/02_dlp_for_adults_ru.ipynb")[
[RU] ]

#strong[Resources:] @billbuchananobeSolvingDiscreteLogarithms2018,
@menezesHandbookAppliedCryptography2018[chap. ~3.6.4],
@menezesHandbookAppliedCryptography2018[alg. ~3.6.2],
@paarUnderstandingCryptographyEstablished2024[chap. ~8.3.3], @theoreticallyPohligHellmanAlgorithm2014
]
#pagebreak(weak: true)
#page(margin: 0pt, image("assets/labs/ru/pdf/02_dlp_for_adults_ru.pdf", page: 1, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/02_dlp_for_adults_ru.pdf", page: 2, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/02_dlp_for_adults_ru.pdf", page: 3, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/02_dlp_for_adults_ru.pdf", page: 4, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/02_dlp_for_adults_ru.pdf", page: 5, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/02_dlp_for_adults_ru.pdf", page: 6, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/02_dlp_for_adults_ru.pdf", page: 7, width: 100%))
#page(margin: 0pt, image("assets/labs/ru/pdf/02_dlp_for_adults_ru.pdf", page: 8, width: 100%))

#pagebreak(weak: true)

= Problem 3. Board of directors. (3 points)

The board of directors of the company "Alice, Bob and Partners" consists of 7
people. The company's charter states that strategic decisions may be adopted by a
simple majority of the votes of the members of the board of directors. At the
same time, Alice and Bob, as senior partners, each have three votes, while the
other members have one vote each.

"Alice, Bob and Partners" contacted the "Legal Aid Bureau" and ordered the
development of a program that would allow documents to be signed electronically
on behalf of the board of directors. The "Legal Aid Bureau" provided a software
implementation in the SageMath 9.3 computer algebra system; the code of this
implementation can be found at the #link("https://drive.google.com/file/d/1Of5wX2KJ0YafV94a9d2DAiQ9pnQUgM3_/view?usp=sharing")[link].
The public key value for signature verification is:

$ (y, g, p) = (189441003666576137454, 376380208497224504084, 835226855261605117963). $

In addition, each member of the board of directors was given an envelope
containing their shares of the secret key for generating a signature; see the
table below.

The "Legal Aid Bureau" explained that the input to the signature algorithm, in
addition to the message being signed, is at least 6 shares of the secret key in
the form of lists of the following kind:

```text
[id, share 1, (share 2), (share 3)]
```

One share of the secret key corresponds to one vote on the company's board of
directors.
was used to generate the secret key shares.

Alice, Dave, Gaby, and Hank voted for "Secret Strategic Decision No. 2". The
minutes of this decision were not published, but its digest is known:

$ m = 14853270393159764412. $

Alice, Dave, Gaby, and Hank signed the digest of Secret Strategic Decision No. 2
and published the signature value $"Sig"$.

Unfortunately, the "Legal Aid Bureau" made a significant mistake during system
development, and this signature does not pass verification.

#table(
  columns: (5),
  inset: 4pt,
  align: left,
  [*Name*], [*ID*], [*Secret key shares*], [], [],
  [Alice], [$1$], [$763474343693843545571$], [$344584470040483854186$], [$12600715829963843364$],
  [Bob], [$2$], [$611696262667678489932$], [$480840619511557347251$], [$727899048865038425476$],
  [Chris], [$17$], [$317561327968548816347$], [], [],
  [Dave], [$137$], [$803007197301833618201$], [], [],
  [Faith], [$284$], [$656308047805615916994$], [], [],
  [Gaby], [$9371$], [$340933951476201072974$], [], [],
  [Hank], [$83754$], [$36734550407886109764$], [], [],
)

Tasks:

1. Provide a formal description of the protocols whose program code is presented
   in the problem. Description examples:
   #link("https://drive.google.com/file/d/1rNAyQeJ3mbfOorm4DqfGeH5dlzsMWU6t/view?usp=sharing")[1],
   #link("https://drive.google.com/file/d/1RPQdTtkUAnwROheR-Zir3sRbLAIKKQHJ/view?usp=sharing")[2],
   #link("https://drive.google.com/file/d/1Tvx2SeuqzA741f8imzA1ZCPL_KJ-tMbe/view?usp=sharing")[3],
   #link("https://drive.google.com/file/d/1-PBbxg5JPbcj9kGTrOhhIsPy-KgKzMHo/view?usp=sharing")[4].
2. Compute the signature value $"Sig"$ for the digest $m$, using the secret key
   shares of the corresponding participants from the table. Implement the
   signature verification algorithm and demonstrate that the obtained signature
   value $"Sig"$ does not pass verification.
3. Find the error in the software implementation developed by the "Legal Aid
   Bureau".
4. \* Fix the error and generate a correct signature value for the digest $m$. If
   necessary, adjust the values of the secret key shares of the members of the
   board of directors. Demonstrate the functionality of the updated system.

#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
#strong[Solution:]
#link("https://github.com/cbr4l0k/modern_cryptographic_algorithms/blob/main/assets/labs/03_board_of_directors.ipynb")[
[EN]],
#link("https://github.com/cbr4l0k/modern_cryptographic_algorithms/blob/main/assets/labs/ru/03_board_of_directors_ru.ipynb")[
[RU]]

#strong[Resources:] @cryptoclearBasicsSecureMultiparty2018, @cryptoclearShamirsSecretSharing2018,
@paarUnderstandingCryptographyEstablished2024[chap.~10.3.1],
@shamirHowShareSecret1979, @ShamirsSecretSharing
]
#pagebreak(weak: true)
#for p in range(1, 15) {
  page(
    margin: 0pt,
    image("assets/labs/ru/pdf/03_board_of_directors_ru.pdf", page: p, width: 100%)
  )
}

#pagebreak(weak: true)

= Problem 4. Alice and Bob's commitment scheme. (2 points)

Alice and Bob developed their own commitment scheme, described below.

*Initialization*

1. Choose an elliptic curve $"EC"$ and a generator point $G$ over the field
   $"GF"(p)$, where $G$ generates a group of sufficiently large order $q$, and also
   choose a prime number $e$.
2. Choose $x$ in $"Z"_q$. The value $x$ is the secret; in Alice and Bob's scheme,
   $x$ is the message.
3. Compute $M = x dot G$.
4. Compute $M' = e dot M$.
5. Compute $x_M$: $M' = (x_M, y_M)$.
6. Compute $H = x_M dot G$.

$"EC"$, $G$, and $e$ are public system parameters.

*Commitment formation*

1. Choose a random $r$.
2. Compute $C = x dot G + r dot H$.

The point $C$ is the commitment for the message $x$.

*Commitment disclosure*

When the user decides to disclose their information, they announce the values
$x$ and $r$. The verifier checks whether $x dot G + r dot H = C$.

*Additional information*

To obtain $x$ as a number, the string $S = S_1 S_2 ... S_n$, consisting of $n$
ASCII characters, is converted into a numeric value using the following formula:

$ "func"(S) = sum_(i=0)^(n-1) "ASCII"(S_(i+1)) dot 2^(8 dot i) $

where $"ASCII"(... )$ is the value of the character in the ASCII table.

Unfortunately, Alice and Bob did not study cryptography very well, and this
scheme is vulnerable.

Tasks:

1. Implement the described commitment scheme in code.
2. Break this scheme. You need to replace the string $S$ for which the commitment
   $C$ was formed with another string $S'$, which will pass verification after
   the commitment is disclosed.
3. \* Propose an improvement to the scheme, closing the vulnerability found, and
   demonstrate what ensures the cryptographic security of the revised protocol.

Any correct values of the parameters of the described scheme, chosen by the
student, may be used to demonstrate the functionality of the software
implementation.

#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
#strong[Solution:]
#link("https://github.com/cbr4l0k/modern_cryptographic_algorithms/blob/main/assets/labs/04_alice_and_bob_commitment_scheme.ipynb")[
[EN]],
#link("https://github.com/cbr4l0k/modern_cryptographic_algorithms/blob/main/assets/labs/ru/04_alice_and_bob_commitment_scheme_ru.ipynb")[
[RU]]

#strong[Resources:] @teamPedersenCommitmentsMath2026,
@billbuchananobePedersenCommitment2018, @WhatArePedersen, @SipprotocolSipprotocol2026
]
#pagebreak(weak: true)

#for p in range(1, 12) {
  page(
    margin: 0pt,
    image("assets/labs/ru/pdf/04_alice_and_bob_commitment_scheme_ru.pdf", page: p, width: 100%)
  )
}
#pagebreak(weak: true)

= Problem 5. Zero-knowledge authentication protocol based on quadratic residues. (2 points)

Consider the following zero-knowledge authentication protocol ($A$ is the prover,
$B$ is the verifier):

*Initialization*

Choose random numbers $N, m$. Choose a number $k: k^2 equiv m "mod" N$.

$N, m$ are public system parameters. The value $k$ is $A$'s secret.

*Protocol*

1. $A$ generates a random $r < N$ and sends $B$ the value
   $a = r^2 "mod" N$.
2. $B$ sends $A$ a random $b in {0, 1}$.
3. $A$ sends $B$ the value $q = k^b dot r "mod" N$.
4. $B$ checks whether $q^2 equiv m^b dot a "mod" N$.

Tasks:

1. Implement the described protocol.
2. What restrictions and additional checks must be imposed for it to work
   correctly?
3. Suppose that at the second stage $B$ deliberately generates the value $b = 1$.
   Carry out an attack on the protocol and implement it.
4. Suppose that at the second stage the value $b in {3, 5}$ is generated. Will
   the protocol be secure in this case? If yes, implement it. If no, prove that
   it will not be secure.

#block(inset: 0.8em, stroke: 0.5pt + gray, radius: 4pt)[
#strong[Solution:]
#link("https://github.com/cbr4l0k/modern_cryptographic_algorithms/blob/main/assets/labs/05_zeroknowledge_authentication_protocol_based_on_quadratic_residues.ipynb")[
[EN]],
#link("https://github.com/cbr4l0k/modern_cryptographic_algorithms/blob/main/assets/labs/ru/05_zeroknowledge_authentication_protocol_based_on_quadratic_residues_ru.ipynb")[
[RU]]

#strong[Resources:] @CS555Lectures[Topic. ~23], @fiatHowProveYourself2006,
@asecuritysite_98604
]

#pagebreak(weak: true)
#for p in range(1, 11) {
  page(
    margin: 0pt,
    image("assets/labs/ru/pdf/05_zeroknowledge_authentication_protocol_based_on_quadratic_residues_ru.pdf", page: p, width: 100%)
  )
}

#pagebreak(weak: true)
#bibliography("hw02_resources.bib", full: true, title: "Resources")
