#import "@local/oh-my-gost:0.1.0": gost-report, introduction, conclusion, appendices, abstract

#show: gost-report.with(
  lang: "en",
  title: [Sum-Check: #linebreak() Protocol Analysis and Empirical Characterization as a Foundation for Zero-Knowledge Proof Systems],
  author: "Juan Pablo Sierra Useche",
  group: "4150C",
  institution: "ITMO University",
  faculty: "Faculty of Information Technology Security",
  department: "Information Security Protocols Of Cyberphysiological Systems",
  city: "Saint Petersburg",
  year: "2026",
  supervisor: " Korzhuk Viktoriya Mikhaylovna ",
  work-type: "Research Internship",

)

#let P = math.cal("P")
#let V = math.cal("V")
#let L = math.cal("L")
#let f = math.cal("f")

#show "Sum-Check": `Sum-Check`
#show "Rust": `Rust`
#show "IP": strong[IP]

#abstract(lang: "en", keywords: ("Sum-Check protocol", "interactive proofs", "multivariate polynomials", "soundness", "zero-knowledge proofs", "polynomial commitments"))[
  Verifying that a multivariate polynomial sums to a claimed value over an
  exponentially large boolean hypercube is intractable by direct enumeration,
  yet the Sum-Check protocol accomplishes this through $v$ rounds of
  interaction at $O(v)$ cost to the verifier. This work analyzes the
  protocol formally, implements it in Rust over a prime field $ZZ_p$, and
  measures three empirical properties: verifier cost against naive
  evaluation, soundness error as a function of field size, and the tradeoff
  between polynomial degree and prover cost. Experiments confirm that
  verifier time grows linearly in $v$ while naive evaluation grows
  exponentially, that soundness error decreases as $1/(|FF|)$ as
  predicted by the Schwartz-Zippel lemma, and that prover cost scales as
  $O(d)$ in the individual degree with a proportional weakening of the
  soundness bound. These results make concrete why Sum-Check alone is not a
  zero-knowledge proof system, and which two additions — polynomial
  commitments for succinctness and randomized blinding for zero knowledge —
  are precisely what systems like GKR, PLONK, and STARKs contribute on top
  of it.
]

#introduction(lang: "en")[
  Some computations are easy to state but expensive to execute. In those
  cases, a natural question appears: if a prover ($#P$) claims that a
  costly computation has a certain result, how can a verifier ($#V$) check
  that result without repeating the whole computation? Simply asking $#V$
  to reproduce every step would give certainty, but it would also destroy
  the purpose of verification when the original computation is large.

  Interactive proofs provide a better way to think about this problem.
  Instead of forcing $#V$ to deterministically recompute everything, $#P$
  and $#V$ exchange a sequence of messages where $#V$ uses randomness to
  test the claim. If the statement is true, an honest prover should be able
  to convince the verifier. If the statement is false, even a dishonest
  prover should fail except with small probability. This makes verification
  tractable without making it naive.

  The Sum-Check protocol is one of the clearest algebraic examples of this
  idea. It verifies a claimed value of a sum of a low-degree multivariate
  polynomial over exponentially many points, usually the boolean hypercube.
  This is powerful because many computations can be encoded as polynomial
  statements, allowing $#V$ to check a large claim through a sequence of
  smaller polynomial identities @lundAlgebraicMethodsInteractive1990.
  Still, Sum-Check is not zero-knowledge by itself: the interaction can
  reveal information about the polynomial or the computation behind the
  claim.

  In this document I will analyze how the Sum-Check protocol is
  constructed, implement it in Rust, measure its behavior empirically,
  and identify what is still needed to lift it into a zero-knowledge
  system. In particular, I will separate what Sum-Check already gives us as
  an interactive proof from what must be added later through commitments,
  hiding techniques, and additional cryptographic structure
  @thalerUnreasonablePowerSumCheckProtocol2020.
]

= Background: Interactive Proofs <chap:background>

Because the Sum-Check protocol is one of many Interactive Proofs systems
(IP), it's relevant to first understand how they behave, their properties,
and the characteristics that make them useful.

Having a language $#L$, an IP is composed by two
actors@thalerProofsArgumentsZeroKnowledge[chap. 3.1]: a *probabilistic
polynomial time verifier algorithm* $#V$, and an interactive (not
necessarily efficient) algorithm $#P$. They exchange messages
$m_1,dots,m_k$ until the verifier decides either to accept or reject
$#P$'s claim.

At the $i^("th")$ round, the message $m_i$ is computed from $x$ (the
original problem input) and the current transcript $t$ from all the
previous messages $t=(m_1,m_2,dots,m_(i-1))$. For $#P$, this could be
expressed as $m_i = P(x,m_1,dots,m_(i-1))$ and for $#V$ it would look like
$m_i = V(x,r,m_1,dots,m_(i-1))$, because $#V$ is a probabilistic
algorithm. Each message generated by it can depend on both all previously
sent messages and a random bit $r$. This probabilistic behaviour is also
present in the output of the protocol $o u t(#V,x,r,#P) in {0,1}$, where
$0$ means that the claim is rejected and $1$ that the claim is accepted.

The two main properties of an IP, are _completeness_ and _soundness_, and
to measure them, every IP has respective errors $delta_c$ and $delta_s$.

1. Completeness: If the statement is true, then $V$ should output $1$ with
   high probability. Formally for $x in L$:
   $ limits(Pr)_r [o u t(#V,x,r,#P) = 1] gt.eq 1 - delta_c $
2. Soundness: If the statement is false, then $V$ should output $1$ with
   low probability. For this, it is assumed that there is a dishonest
   prover $#P'$ trying to convince the verifier to accept even when
   $x in.not #L$:
   $ limits(Pr)_r [o u t(#V, x, r, #P') = 1] <= delta_s . $


Additionally, efficiency is not directly a technical characteristic of an
IP; but in general, it is expected that under this type of system, $#V$
does less work than by performing the direct computation.

Algebraic structure makes this interaction especially powerful. When the
messages exchanged by $#P$ and $#V$ are evaluations of low-degree
polynomials over a finite field, $#V$ can choose a random field element and
test whether the prover's message is consistent with the expected
polynomial identity. If the prover is dishonest, two different low-degree
polynomials can agree only in a limited number of points, so a single
random challenge can rule out the lie with high probability. This is the
core idea that the Sum-Check protocol exploits.

= The Sum-Check Protocol

== What Sum-Check Promises

To be more specific, the Sum-Check protocol could be classified as an
algebraic interactive proof. This means that the protocol operates over a
finite field $FF$, and that the statements being proved are naturally
expressed as low-degree polynomial equations. This is a very powerful
framework, because many problems can be encoded as polynomial equations,
and Shamir's theorem `IP=PSPACE` shows that interactive proofs with
polynomial-time verifiers are much more expressive than ordinary
deterministic verification @shamir1992ippspace.

For example, the value of an arithmetic circuit can be represented by
polynomial constraints, and counting the number of satisfying assignments
of a boolean formula, which is a $#P$-complete problem, can also be
expressed as a sum of a low-degree polynomial over the boolean hypercube
@lundAlgebraicMethodsInteractive1990.

Currently, the Sum-Check protocol is a fundamental building block in many
modern proof systems, like zk-SNARKs and zk-STARKs, where it is used to
verify the correctness of computations encoded as arithmetic circuits. But
by itself, it is not a zero-knowledge protocol, and it is not succinct over
NP statements. For this reason, techniques like polynomial commitments,
Fiat-Shamir transformation, and others are combined with Sum-Check in
larger systems to obtain properties such as non-interactivity, succinct
verification, or zero knowledge.

With this in mind, the next step is to state precisely what Sum-Check is
trying to verify. The protocol is not about checking an arbitrary
computation directly, but about checking a particular algebraic claim: the
value of a large sum.

== Problem Statement

The actual Sum-Check protocol is defined as follows
@thalerProofsArgumentsZeroKnowledge[chap.~4.1]:

Assume that we are given a multivariate polynomial $g$ defined over the
finite field $FF$, with individual degree at most $d$. The prover $#P$
claims that the following sum is equal to $H$:

$
H := sum_(b_1 in {0,1})sum_(b_2 in {0,1}) ... sum_(b_v in {0,1}) g(b_1,
dots, b_v) .
$

While in theory, the sums could be computed as $sum_(b in B^v) g(b)$, for
any $B subset.eq FF$, the most common situation is for $B = {0,1}$, which
is the boolean hypercube. Which means that the direct evaluation of this
sum would require evaluating $g$ on $2^v$ points, which is computationally
expensive for large $v$. In contrast, using the Sum-Check protocol reduces
the verification task to $v$ rounds of interaction, simple checks on
univariate polynomials, and one final evaluation of $g$ at a single
point.

$
O(v + ["cost to evaluate " g " at a single input in " FF^v ])
$

*Remark:* For this, it's assumed that $#V$ has knowledge of the field $FF$,
either knows the polynomial $g$ or has access to an oracle#footnote[ In
this context, an oracle is a black-box procedure that lets the verifier
query the value of $g$ at chosen points without necessarily knowing the
full explicit description of $g$. ] to evaluate $g$ at specific points, and
the value $H$ that $#P$ is claiming.

This problem statement shows the basic tension of the protocol: the sum is
too large to recompute directly, but it has enough algebraic structure to
be checked indirectly.

== Intuition: Breaking the Sum Into Rounds<chap:intuition>

We know that the sum $H$ is defined as a computationally expensive sum of
$g$ over the boolean hypercube. The main idea of the Sum-Check protocol is
to break down this large sum into smaller, more manageable pieces, and to
check the consistency of these pieces through interaction between the
$#P$ and $#V$, using randomness to make false claims difficult to maintain
@IntuitionSumcheckProtocol.

The protocol starts with $#P$ sending $s_1(X_1)$, whose values at $0$ and
$1$ should add up to $H$; followed by a series of rounds where $#P$ sends
univariate polynomials $s_i(X_i)$ that represent the partial sums of $g$
over the remaining variables, each round setting one variable to a random
value chosen by $#V$ until all variables have been fixed. While this is
happening, $#V$ checks the consistency of the polynomials sent by $#P$ by
evaluating them at random points, ensuring that they match the expected
sums based on the previous rounds. Finally, after $v$ rounds, $#V$ checks
that the final evaluation of $g$ at the chosen random points matches the
last polynomial sent by $#P$.

Here completeness is straightforward: if $#P$ is honest, all checks will
pass, because the polynomials sent by $#P$ will correctly represent the
sums of $g$ over the remaining variables. The formal version of the
protocol makes this intuition explicit by defining exactly which
polynomial is sent at each round and which consistency check $#V$
performs.

== Formal Protocol

Strictly speaking, the Sum-Check protocol is defined as follows:

Let $g in FF[X_1,dots,X_v]$ be the polynomial, and let $#P$ claim that
$H = sum_(b in {0,1}^v) g(b)$. For an honest prover, the polynomial sent
at round $i$ is the partial sum

$
s_i(X_i) =
sum_(b_(i+1) in {0,1}) dots sum_(b_v in {0,1})
g(r_1,dots,r_(i-1), X_i, b_(i+1),dots,b_v),
$

where $r_1,dots,r_(i-1)$ are the random field elements previously chosen
by $#V$. The interaction can be summarized as follows:

#set par(justify: false)
#figure(
  table(
    columns: (1.19fr, 2.25fr, 2.6fr, 1.7fr),
    inset: 6pt,
    stroke: 0.5pt,
    align: (left, left, left, left),
    table.header(
      [*Phase*],
      [*Prover message*],
      [*Verifier check*],
      [*Verifier state*],
    ),
    [*Input*],
    [$g$, $H$, $FF$, and the number of variables $v$ are fixed.],
    [$#V$ knows $H$ and can evaluate $g$ at chosen points.],
    [No random values have been sampled yet.],

    [*Round $1$*],
    [$#P$ sends a univariate polynomial $s_1(X_1)$.],
    [$#V$ checks#linebreak() $s_1(0) + s_1(1) = H$ #linebreak()and the expected degree bound.],
    [$#V$ samples $r_1 <- FF$.],

    [*Round $i$, #linebreak()$2 <= i <= v$*],
    [$#P$ sends a univariate polynomial $s_i(X_i)$.],
    [$#V$ checks#linebreak() $s_i(0) + s_i(1) = s_(i-1)(r_(i-1))$ #linebreak()and the expected degree bound.],
    [$#V$ samples #linebreak() $r_i <- FF$.],

    [*Final check*],
    [No new polynomial is sent.],
    [$#V$ checks #linebreak()$s_v(r_v) = g(r_1,dots,r_v)$.],
    [$#V$ accepts if all checks passed; otherwise it rejects.],
  ),
  caption: [Formal structure of the Sum-Check protocol.],
)<tab:formal-structure>
#set par(justify: true)


If all checks pass, $#V$ accepts the claimed value $H$; otherwise, it
rejects. The degree checks are important because the protocol depends on
the fact that the prover's messages are low-degree univariate
polynomials.

The following example shows the same structure in a small finite field,
where every polynomial and every verifier check can be written explicitly.

== Worked Example: Honest Prover<chap:worked_example>

Now, I'll use the procedure described in @tab:formal-structure to display
how the protocol works over a small example.

Let the field be $FF_17$, and let

$
g(X_1,X_2) = X_1 + 2 X_2 + 3 X_1 X_2.
$

The prover claims that the sum of $g$ over the boolean hypercube is

$
H = sum_(b_1 in {0,1}) sum_(b_2 in {0,1}) g(b_1,b_2).
$

Directly evaluating the four points gives

$
g(0,0)=0, quad g(1,0)=1, quad g(0,1)=2, quad g(1,1)=6,
$

so the claimed value is $H = 0 + 1 + 2 + 6 = 9 in FF_17$.

In the first round, the honest prover sends

$
s_1(X_1)  &= sum_(b_2 in {0,1}) g(X_1,b_2)
&= g(X_1,0) + g(X_1,1)
&= X_1 + (X_1 + 2 + 3X_1)
&= 2 + 5X_1.
$

The verifier checks

$
s_1(0) + s_1(1) = 2 + 7 = 9 = H.
$

Then the verifier samples a random value. For this example, assume
$r_1 = 4$.

In the second round, the prover sends the polynomial obtained by fixing
the first variable to $r_1$:

$
s_2(X_2)  &= g(4,X_2)
&= 4 + 2X_2 + 12X_2
&= 4 + 14X_2.
$

The verifier now checks consistency with the previous round:

$
s_2(0) + s_2(1) = 4 + 18 = 22 equiv 5 mod 17,
$

while

$
s_1(r_1) = s_1(4) = 2 + 5 dot 4 = 22 equiv 5 mod 17.
$

Since both values are equal in $FF_17$, the verifier continues. Finally,
assume that the verifier samples $r_2 = 6$. The final check is

$
s_2(r_2) = s_2(6) = 4 + 14 dot 6 = 88 equiv 3 mod 17,
$

and

$
g(r_1,r_2) = g(4,6) = 4 + 2 dot 6 + 3 dot 4 dot 6
= 88 equiv 3 mod 17.
$

Both values match, so the verifier accepts the claimed value $H = 9$.

= Correctness Analysis

Like it was mentioned in @chap:background, the correctness of an IP relies
on two main properties: completeness and soundness. And like it was briefly
explained in @chap:intuition, the completeness of the Sum-Check protocol is
straightforward, while the soundness requires a more detailed analysis
based on the algebraic properties of low-degree polynomials and the
randomness used by the verifier.

Completeness and soundness play different roles in this protocol.
Completeness holds by construction: if $#P$ is honest, then every
polynomial sent in each round is the correct partial sum, so all the
verifier's consistency checks will pass. The interesting part is
soundness, because it explains why a dishonest prover cannot usually make
an incorrect claim survive the verifier's random challenges.

== Soundness Analysis<chap:soundness_analysis>

For soundness, let us assume
$H eq.not sum_((x_1,dots,x_v) in {0,1}^v) g(x_1,dots,x_v)$, and a
dishonest prover $#P'$ is trying to convince $#V$ that the claimed value is
actually correct. For this to happen, $#P'$ would need to send polynomials
$s_i(X_i)$ that are consistent with the correct partial-sum polynomials
$g_i(X_i)$. If there is at least one round where $#P'$ sends a univariate
polynomial $s_i(X_i)$ that does not match the correct partial sum

$ s_i(X_i) eq.not sum_((x_(i+1), dots, x_v) in {0,1}^(v-i)) g(r_1,dots,r_(i-1), X_i, x_(i+1),dots,x_v),$

then the prover can pass that round only if $g_i(r_i) = s_i(r_i)$. For
every round, $g_i$ and $s_i$ both have degree at most $d$, and it follows
that if $g_i eq.not s_i$, the probability that they agree at a random value
is at most $d /(|FF|)$. Then by applying a union bound over the $v$ rounds,
the probability that $#P'$ can send such polynomials where $g_i eq.not s_i$
yet $g_i(r_i) eq s_i(r_i)$ is at most $(d v)/(|FF|)$.

=== The Schwartz-Zippel Lemma

Looking at the value $d /(|FF|)$, it might look arbitrary, but it is
actually a consequence of the Schwartz-Zippel lemma, which states that if
we have a non-zero polynomial $P$ of total degree $d$ over a finite field
$FF$, and we choose a random point $r$ from $FF^n$, then the probability
that $P(r) = 0$ is at most $d /(|FF|)$. In the context of the Sum-Check
protocol, if the dishonest prover sends an incorrect polynomial $s_i$ that
differs from the correct partial sum $g_i$, then the difference $P(X_i) =
s_i(X_i) - g_i(X_i)$ is a non-zero polynomial of degree at most $d$.
Therefore, the probability that this incorrect polynomial passes the
verifier's check at a random point $r_i$ is at most $d /(|FF|)$, which is
the basis for the soundness guarantee of the protocol.

=== Example: Catching a dishonest prover

I will finish the soundness analysis with an example that shows how each
part of the protocol contributes to correctness and soundness
@mit65610staff2026sumcheck.

Now consider the same polynomial from the previous example, but assume that
the prover is dishonest. The goal of $#P'$ is to send a wrong polynomial in
one of the rounds while still trying to pass the verifier's consistency
checks.

Let the field be $FF_17$, and let

$
g(X_1,X_2) = X_1 + 2 X_2 + 3 X_1 X_2.
$

As before, the true sum over the boolean hypercube is

$
H = sum_(b_1 in {0,1}) sum_(b_2 in {0,1}) g(b_1,b_2) = 9 in FF_17.
$

In the first round, the dishonest prover behaves honestly and sends

$
s_1(X_1)  &= sum_(b_2 in {0,1}) g(X_1,b_2)
&= g(X_1,0) + g(X_1,1)
&= X_1 + (X_1 + 2 + 3X_1)
&= 2 + 5X_1.
$

The verifier checks

$
s_1(0) + s_1(1) = 2 + 7 = 9 = H.
$

So the first round passes. Then the verifier samples a random value. As in
the previous example, assume $r_1 = 4$. Therefore, the value that the next
round must be consistent with is

$
s_1(r_1) = s_1(4) = 2 + 5 dot 4 = 22 equiv 5 mod 17.
$

If the prover were honest, the second polynomial would be

$
s_2(X_2)  &= g(4,X_2)
&= 4 + 2X_2 + 12X_2
&= 4 + 14X_2.
$

However, the dishonest prover $#P'$ sends instead

$
hat(s)_2(X_2) = 5X_2.
$

This is not the correct polynomial, since

$
hat(s)_2(X_2) eq.not s_2(X_2).
$

Still, it passes the verifier's consistency check:

$
hat(s)_2(0) + hat(s)_2(1) = 0 + 5 = 5,
$

and

$
s_1(r_1) = s_1(4) = 5.
$

Therefore,

$
hat(s)_2(0) + hat(s)_2(1) = s_1(r_1),
$

so the verifier cannot reject yet.

Finally, assume that the verifier samples $r_2 = 6$. The value obtained
from the dishonest polynomial is

$
hat(s)_2(r_2) = hat(s)_2(6) = 5 dot 6 = 30 equiv 13 mod 17.
$

But the verifier also evaluates the original polynomial at the random
point:

$
g(r_1,r_2) = g(4,6)
= 4 + 2 dot 6 + 3 dot 4 dot 6
= 88 equiv 3 mod 17.
$

Since

$
hat(s)_2(r_2) = 13 eq.not 3 = g(r_1,r_2),
$

the final check fails, and the verifier rejects.

This example shows that even if a dishonest prover can pass the intermediate
sum-consistency checks, it can still be caught when the verifier performs
the final random evaluation of $g$. Therefore, the final check

$
s_v(r_v) = g(r_1,dots,r_v)
$

is necessary for the soundness of the Sum-Check protocol.

The bound $(d v)/(|FF|)$ should be read as a design parameter, not only as
a theoretical statement. Once the degree $d$ and the number of variables
$v$ are fixed by the computation, the protocol designer controls the
soundness error by choosing a sufficiently large finite field $FF$. In
@chap:empirical, we vary these parameters empirically to confirm this bound holds
in practice.

= Implementation

== Design Decisions

The implementation is written in Rust, using only the standard library.
This keeps the protocol logic visible: field arithmetic, prover messages,
verifier checks, and final evaluation are all represented directly, without
delegating polynomial manipulation to an external symbolic library.

Field elements are represented as integers modulo a configurable prime
$p$. This is enough for the examples in this document, because all
operations are performed over a prime finite field $FF_p$. The field
operations are therefore ordinary integer operations followed by reduction
modulo $p$, encapsulated in a `Zmod` struct.

Multivariate polynomials are represented as Rust closures. A polynomial
$g in FF[X_1,dots,X_v]$ is implemented as a closure that receives a slice
of field elements and returns one field element. This representation is
compact and matches the verifier's oracle view of the protocol: the
verifier does not need to manipulate the full symbolic expression of $g$,
but it must be able to evaluate $g$ at selected points.

The formal protocol leaves some computational details implicit. In
particular, the prover must actually compute each partial-sum univariate,
the verifier must evaluate the received polynomial at $0$, $1$, and at the
sampled challenge, and all arithmetic must be reduced in the field. The
implementation makes these steps explicit.

== Core Components

The field arithmetic helpers reduce every operation modulo the chosen
prime $p$, wrapped in a `Zmod` struct.

```rust
#[derive(Clone, Debug)]
pub struct Zmod {
    p: u64,
}
impl Zmod {
    pub fn new(p: u64) -> Self {
        assert!(p > 1, "the modulus must be greater than one");
        Self { p }
    }
    pub fn modulus(&self) -> u64 { self.p }
    pub fn reduce(&self, x: u64) -> u64 { x % self.p }
    pub fn add(&self, a: u64, b: u64) -> u64 {
        ((a as u128 + b as u128) % self.p as u128) as u64
    }
    pub fn mul(&self, a: u64, b: u64) -> u64 {
        ((a as u128 * b as u128) % self.p as u128) as u64
    }
}
```

These methods implement arithmetic in $FF_p$, which is the concrete field
$FF$ used by the protocol.

The prover's round function computes the partial-sum univariate
$s_i(X_i)$ after fixing the verifier's previous random challenges.

```rust
fn eval(&self, x: u64) -> u64 {
    let var_index = self.fixed.len();
    let remaining = self.total_vars - var_index - 1;
    let base_len = self.fixed.len() + 1;

    let mut point = self.fixed.clone();
    point.push(x);
    point.resize(base_len + remaining, 0);

    let mut total = 0u64;
    for mask in 0..(1usize << remaining) {
        for j in 0..remaining {
            point[base_len + j] = ((mask >> j) & 1) as u64;
        }
        total = self.field.add(total, (self.g)(&point));
    }
    total
}
```

This method corresponds to the formal polynomial

$
s_i(X_i) =
sum_(b_(i+1) in {0,1}) dots sum_(b_v in {0,1})
g(r_1,dots,r_(i-1), X_i, b_(i+1),dots,b_v).
$

The verifier's check function tests the round consistency condition
$s_i(0) + s_i(1) = c$, where $c$ is either the claimed sum $H$ in the first
round or the previous polynomial evaluated at the previous random
challenge.

```rust
fn check_round<G>(&mut self, sum: &PartialSum<'_, G>, challenge: Option<u64>) -> RoundResult
where G: Fn(&[u64]) -> u64 {
    let computed = self.field.add(sum.eval(0), sum.eval(1));
    let claimed = self.field.reduce(self.current_claim);
    let result = RoundResult {
        accepted: computed == claimed,
        computed,
        claimed,
    };
    let challenge = challenge.unwrap_or_else(|| self.sample_challenge());
    self.current_claim = sum.eval(challenge);
    self.challenges.push(challenge);
    result
}
```

This is the implementation of the verifier checks
$s_1(0) + s_1(1) = H$ and
$s_i(0) + s_i(1) = s_(i-1)(r_(i-1))$.

== Full Protocol Run

The following run uses the same polynomial and challenges as the worked
example from @chap:worked_example. Because `check_round` accepts an
optional fixed challenge instead of sampling one at random, the exact
values $r_1 = 4$ and $r_2 = 6$ from that example can be supplied
directly.

$
g(X_1,X_2) = X_1 + 2 X_2 + 3 X_1 X_2
$

over $FF_17$, with $r_1 = 4$ and $r_2 = 6$.

```rust
fn main() {

    let field = Zmod::new(17);
    let g = |point: &[u64]| {
        let (x1, x2) = (point[0], point[1]);
        field.add(
            x1,
            field.add(field.mul(2, x2), field.mul(3, field.mul(x1, x2))),
        )
    };

    let claim = boolean_hypercube_sum(&g, &field, 2);
    let mut verifier = Verifier::new(field.clone(), claim);

    println!("Initial claim: H = {claim}");

    for challenge in [4, 6] {
        let sum = PartialSum::new(
          &g,
          &field,
          verifier.challenges().to_vec(), 2
        );
        println!("{:?}", verifier.check_round(&sum, Some(challenge)));
    }

    println!("Final verification: {:?}", verifier.finalize(&g));
}

```
#pagebreak(weak: true)

```rust
fn boolean_hypercube_sum<G>(polynomial: &G, field: &Zmod, total_vars: usize) -> u64
where G: Fn(&[u64]) -> u64,
{
    let mut sum = 0;
    let mut point = vec![0; total_vars];
    for mask in 0..(1usize << total_vars) {
        for (i, coordinate) in point.iter_mut().enumerate() {
            *coordinate = ((mask >> i) & 1) as u64;
        }
        sum = field.add(sum, polynomial(&point));
    }
    sum
}
```


The output is:

```text
Initial claim: H = 9
RoundResult { accepted: true, computed: 9, claimed: 9 }
RoundResult { accepted: true, computed: 5, claimed: 5 }
Final verification: RoundResult { accepted: true, computed: 3, claimed: 3 }
```

This matches the worked example: the first round checks
$s_1(0) + s_1(1) = 9$, the second round checks
$s_2(0) + s_2(1) = 5$, and the final check verifies that
$s_2(6) = g(4,6) = 3$ in $FF_17$.

= Empirical Characterization <chap:empirical>

The theory makes three quantitative predictions about the Sum-Check
protocol. First, the verifier's work should grow linearly in the number of
variables $v$ while naive evaluation grows as $2^v$. Second, the
probability that a dishonest prover escapes detection should decrease as
the field grows, tracking the bound $(d v) / (|FF|)$ from
@chap:soundness_analysis. Third, polynomial degree $d$ should affect both
prover cost and soundness quality at the same time. This section tests each
prediction against measurements from the Rust implementation described in
the previous section, stating the expected outcome before each experiment.

The experiments were compiled and run in release mode on the same hardware,
and each timing is a best-of-$n$ minimum over independent repetitions to
reduce scheduling noise.

== Verifier Cost vs. Naive Evaluation <chap:verifier-cost>

The central efficiency claim of Sum-Check is that the verifier performs $O(v)$
work rather than $O(2^v)$ work @thalerProofsArgumentsZeroKnowledge[chap.~4.1].
To observe this concretely, it is important to separate the two sides of the
protocol: the prover runs offline and sends $v$ univariate polynomials, while
the verifier only checks consistency and makes one oracle query. The experiment
measures these two costs independently.

The polynomial was fixed as

$
g(X_1, dots, X_v) = X_1 + X_2 + dots + X_v
$

over $FF_1009$, and $v$ was varied from 5 to 22. Two timings were recorded at
each value of $v$.

1. *Naive evaluation*: the verifier enumerates all $2^v$ inputs and evaluates
   $g$ at each to compute the sum directly.
2. *Sum-Check verifier*: the prover's messages (pairs $(s_i(0), s_i(1))$ for
   each degree-1 partial sum) are pre-computed offline. The verifier timer
   covers only the $v$ consistency checks, the $v$ linear-interpolation
   evaluations $s_i(r_i)$, and the single oracle query $g(r_1,dots,r_v)$.

Since $g$ has individual degree 1, the verifier can recover $s_i(r_i)$ from
$(s_i(0), s_i(1))$ by the formula $s_i(r) = s_i(0) + r dot (s_i(1) -
s_i(0))$, with no further calls to $g$.

The expected result is that naive time doubles at each step while verifier time
grows by a nearly constant amount. @fig:verifier-cost shows the measurements.

#set par(justify: false)
#figure(
  image("plots/verifier_cost.png", width: 100%),
  caption: [
    Verifier wall-clock time vs. naive evaluation as $v$ increases.
    Field: $FF_1009$, degree $d = 1$.
    Naive time (red) doubles roughly with each increment of $v$;
    verifier time (blue) grows from 0.22 $mu$s at $v = 5$ to 1.04 $mu$s
    at $v = 22$, a $4.6 times$ increase over the same range where naive grows
    by a factor of $2^17 approx 131 000$.
  ],
)<fig:verifier-cost>
#set par(justify: true)

By $v = 22$, the verifier completes in approximately 1 $mu$s while naive
evaluation takes over 1 second (1 015 939 $mu$s), a speedup of nearly $10^6$.
The verifier's time grows slowly not only because there are $v$ rounds, but
because each round requires only $O(1)$ arithmetic operations on the received
polynomial values. The oracle query adds one evaluation of $g$ at the fixed
point $(r_1,dots,r_v)$, which is itself $O(v)$. The overall cost is thus
$O(v)$, confirming the theoretical claim from @chap:background.

== Soundness Error in Practice <chap:soundness-empirical>

The soundness analysis in @chap:soundness_analysis establishes that the probability
of a dishonest prover escaping detection is at most $(d v) / (|FF|)$. Choosing
a larger field directly reduces this bound, which is the protocol's main
mechanism for trading field size against security. To test this empirically, a
concrete cheating strategy was constructed and run against 1000 independent
verifier executions at each of six field sizes.

The polynomial and degree were fixed at $g(X_1,X_2,X_3) = X_1 + X_2 + X_3 +
X_1 X_2 + X_1 X_3 + X_2 X_3$ with $v = 3$ and individual degree $d = 2$,
giving a theoretical soundness bound of $(d v)/(|FF|) = 6 / (|FF|)$.

The dishonest prover behaves honestly in rounds 1 and 2, then in the final
round sends a tampered polynomial $hat(s)_3(X) = s_3(X) + X(X - 1)$ instead
of the correct partial sum. The polynomial $X(X - 1)$ evaluates to $0$ at both
$X = 0$ and $X = 1$, so the sum constraint $hat(s)_3(0) + hat(s)_3(1) =
s_2(r_2)$ still holds and the intermediate check passes. The tamper is only
visible at the final oracle step, where the verifier compares $hat(s)_3(r_3)$
against $g(r_1, r_2, r_3)$. The two values agree only if $r_3(r_3 - 1) = 0$,
i.e., if $r_3 in {0, 1}$, which happens with probability $2 / (|FF|)$.

The actual escape probability for this strategy is therefore $2 / (|FF|)$,
a factor of $v$ below the theoretical bound $6 / (|FF|)$. @fig:soundness
shows the theoretical catch rate $1 - 6 / (|FF|)$ alongside the empirical
catch rate from 1000 trials at each field size.

#set par(justify: false)
#figure(
  image("plots/soundness_error.png", width: 88%),
  caption: [
    Theoretical bound $1 - (d v) / (|FF|)$ (red) and empirical catch rate (blue)
    as $|FF|$ grows, with $d = 2$, $v = 3$, and 1000 trials per field size.
    The empirical catch rate consistently exceeds the theoretical guarantee
    because the chosen cheating strategy is less effective than the worst case
    the bound covers.
  ],
)<fig:soundness>
#set par(justify: true)

The empirical catch rate is consistently higher than the theoretical bound
across all field sizes. At $|FF| = 17$, the bound guarantees only a 64.7%
catch rate, while in practice 88% of dishonest runs were caught. This gap
is expected: the bound $(d v) / |FF|$ is a worst-case guarantee that must
hold for any cheating strategy, including adversarially optimized ones. The
strategy used here, tampering only in the last round with $X(X-1)$, happens
to have escape probability $2/(|FF|)$, not $6/(|FF|)$, because it
only introduces a degree-2 deviation with two fixed roots. A maximally
adversarial prover, allowed to choose its tamper polynomial adaptively after
seeing the challenges, could approach the bound more closely.

The result confirms the design criterion: the empirical escape rate and the
theoretical bound both decrease as $|FF|$ grows, and the empirical rate is
always at or below the bound. At $|FF| = 65537$, the bound guarantees a catch
rate above $1 - 10^{-4}$, and no escapes were observed across 1000 trials.
In practice, this confirms that choosing $|FF|$ large enough makes the
protocol's soundness error negligible, exactly as predicted by the
Schwartz-Zippel argument.

== Effect of Polynomial Degree <chap:degree-effect>

The variable $d$ appears in both the soundness bound $( d v ) / (|FF|)$ and
in the prover's computation cost. For a polynomial of individual degree
$d$, each partial sum $s_i(X_i)$ has degree $d$ in $X_i$, which means that
computing $s_i(X_i)$ requires evaluating $g$ at $d + 1$ points for each
binary assignment of the remaining variables. If $g$ itself is computed
with $O(d)$ field operations per call, the total prover cost per round
grows as $O(d dot 2^(v - i))$, and the cumulative cost across all $v$
rounds is $O(d dot 2^v)$. Both quantities --- prover cost and soundness
error --- are therefore linear in $d$.

To observe this tradeoff, the number of variables was fixed at $v = 6$ and
the field at $FF_1009$, and the degree was varied by using the family

$ g_d (X_1, dots, X_6) = sum_(j=1)^6 X_j^d. $

Computing $X_j^d$ requires $d$ multiplications per variable, so each
evaluation of $g_d$ takes $O(d)$ field operations. The prover time was
measured as the median over 200 full protocol runs covering all $v$ rounds
and the final oracle query. The soundness error is given by $(d v)/(|FF|)
= (6d)/1009$.

#set par(justify: false)
#figure(
  image("plots/degree_effect.png", width: 100%),
  caption: [
    Top: total prover time (all $v = 6$ rounds) as the individual degree $d$
    increases from 1 to 10. Bottom: theoretical soundness error $(6d) / 1009$
    for the same degrees. Both quantities grow linearly with $d$.
    Field: $FF_1009$.
  ],
)<fig:degree-effect>
#set par(justify: true)

Both panels confirm the linear relationship. The prover time grows from
29.6 $mu$s at $d = 1$ to 127.8 $mu$s at $d = 10$, a $4.3 times$ increase
consistent with an $O(d)$ cost model, while the soundness error grows from
$0.0059$ to $0.0595$ over the same range.

The tradeoff is inherent and cannot be avoided by design choices within the
Sum-Check protocol alone. Any computation whose natural polynomial
representation requires individual degree $d > 1$ will weaken the soundness
bound by a factor of $d$ relative to a degree-1 encoding, unless the field
size $|FF|$ is enlarged proportionally to keep the product $(d v) / (|FF|)$
small. In practice, this means that the protocol designer must account for
the degree of the computation being encoded: a low-degree arithmetic
circuit fits well into Sum-Check with a moderate field size, while a
computation that naturally produces high-degree polynomial representations
forces a larger field, more rounds, or a different encoding. This is one
reason why modern proof systems that build on Sum-Check invest in keeping
the degree of their polynomial representations low, or link Sum-Check to
polynomial commitment schemes that can absorb the degree cost separately
@thalerUnreasonablePowerSumCheckProtocol2020.

= Toward Zero Knowledge

The empirical results confirm that Sum-Check is efficient and sound: the
verifier's cost is linear in $v$, the soundness error decreases as $|FF|$
grows, and both claims hold in practice. Yet the protocol as described is
not a zero-knowledge proof, and it is not succinct in the sense required by
modern proof systems. Understanding why each property is absent, and which
tool restores it, explains how Sum-Check fits into the larger architecture
of systems like GKR, PLONK, and STARKs.

== Zero Knowledge

A proof system is zero-knowledge if the verifier learns nothing from the
interaction beyond the truth of the claim itself. Formally, for every
efficient verifier $#V^*$, there must exist a simulator that can produce a
transcript indistinguishable from a real interaction, without any knowledge
of the witness @thalerProofsArgumentsZeroKnowledge[chap.~19]. Sum-Check
fails this test because the prover's messages, the univariate polynomials
$s_i(X_i)$, are the actual partial sums of $g$ restricted to the verifier's
previous challenges. Seeing $s_1(X_1)$ and the challenge $r_1$ reveals
exactly the marginal distribution of $g$ when the first variable is fixed
to $r_1$, which is genuine information about $g$ that a simulator without
access to $g$ cannot reproduce. A zero-knowledge variant would require the
prover to blind each polynomial before sending it. One standard technique
is for the prover to add a random low-degree polynomial $rho_i(X_i)$ to
$s_i(X_i)$ in a way that the commitment scheme absorbs the blinding term,
so the verifier can still check consistency without learning the underlying
values. This is precisely the role played by randomized polynomial
commitments in protocols like zk-STARK and PLONK: the prover commits to
the blinded polynomial rather than sending its evaluations in the clear,
and a separate opening protocol allows consistency to be checked without
exposing the polynomial itself @ZeroKnowledgeProofs2014.

== Succinctness

Succinctness is a separate requirement: the proof should be short and
verification should be fast, ideally independent of the size of the
original computation. Sum-Check is efficient for the verifier in the sense
that $#V$ performs $O(v)$ work instead of $O(2^v)$, but the protocol still
requires $v$ rounds of interaction and $v$ prover messages, one per
variable. If $g$ encodes a computation over an arithmetic circuit with $n$
gates and the circuit is arithmetized with $O(log n)$ variables, the
$O(v)$ verifier cost becomes $O(log n)$, which is already useful. However,
the interaction is still present: $#V$ and $#P$ must exchange $v$ messages,
and the final oracle query requires $#V$ to evaluate $g$ at a single field
point, which itself can be expensive if $g$ is not given by a short circuit.
Polynomial commitment schemes solve this by replacing the final oracle query
with a short cryptographic proof. Instead of querying $g$ directly, the
prover commits to $g$ at the start of the protocol using a scheme such as
KZG @thalerProofsArgumentsZeroKnowledge[chap.~15] or FRI, and at the end
opens the commitment at the point $(r_1,dots,r_v)$. The opening proof is a
fixed-size object (a single group element for KZG, a logarithmic-length
Merkle path for FRI) regardless of the degree of $g$. The Fiat-Shamir
transform @thalerProofsArgumentsZeroKnowledge[chap.~19] then removes
the interaction entirely by deriving all of the verifier's random challenges
deterministically from a hash of the transcript, turning $v$ rounds of
interaction into a single non-interactive proof string.

== Sum-Check in Practice

These two additions — polynomial commitments for succinctness and zero-
knowledge blinding — are precisely what modern proof systems contribute on
top of Sum-Check. The GKR protocol applies Sum-Check layer by layer over an
arithmetic circuit, reducing the claim about the circuit's output to a
claim about values at the inputs, and then reduces that claim to a single
polynomial evaluation via a commitment. PLONK and its variants encode the
circuit as a constraint system over a structured domain, use
Sum-Check-style reduction to compress many constraints into one, and then
prove the compressed claim with a KZG commitment. STARKs replace KZG with
FRI, which requires only hash functions rather than elliptic-curve
pairings, making the scheme post-quantum. In all three cases, Sum-Check is
the algebraic engine that converts an exponentially large sum into a single
field evaluation; the commitment scheme is the cryptographic layer that
makes that evaluation verifiable without revealing the polynomial or
requiring the verifier to recompute it
@thalerUnreasonablePowerSumCheckProtocol2020. The properties measured in
@chap:empirical — verifier cost, soundness error, and degree tradeoffs —
remain the same in these larger systems; what changes is the mechanism used
to establish the final oracle query in a way that is simultaneously
succinct and zero-knowledge.

#conclusion(lang: "en")[
  What Sum-Check reveals, more than anything, is that the size of a
  verification problem is not determined by the size of the domain but by
  the structure of its polynomial encoding. The number of variables $v$
  and the individual degree $d$ are the two parameters that control
  everything — verifier cost, prover cost, and the soundness bound — and
  they can be set independently. This separation is not incidental; it is
  the central idea behind the modular way that modern proof systems are
  designed. Arithmetization decides $v$ and $d$; the field size $|FF|$
  decides how tight the guarantee is; the commitment scheme decides whether
  the last oracle query is cheap. The protocol exposes all three choices
  as distinct and tradeable.

  The implementation produced one genuine surprise. In the first version
  of the verifier cost experiment, the verifier measured as slower than
  the naive evaluator. The cause was not a bug in the protocol logic but
  a misplaced abstraction boundary: the `check_round` method called
  `PartialSum::eval`, which silently performed $O(2^(v-i))$ field
  evaluations to compute the prover's message on the verifier's behalf.
  Correcting this required pre-computing all prover messages offline and
  timing only the verifier's cheap arithmetic. The lesson was not specific
  to Rust: in an interactive proof, the prover and verifier perform
  fundamentally different amounts of work, and any implementation that
  conflates the two will produce results that are hard to interpret.

  The most immediate open question this work leaves is about
  arithmetization. The degree tradeoff experiment ended on a design note:
  any computation whose polynomial representation requires high individual
  degree either weakens the soundness bound or forces a larger field.
  Modern systems like PLONK and AIR-based STARKs solve this by constructing
  specialized polynomial encodings that keep $d$ small, but the question
  of how to arithmetize an arbitrary computation as efficiently as possible
  is still active research. Implementing a concrete arithmetization for a
  nontrivial circuit and measuring how the encoding choice propagates
  through the Sum-Check parameters would be a natural next step.
]

#pagebreak(weak: true)
#bibliography( "references.bib", title: "REFERENCES", style: "ieee", full:true)
