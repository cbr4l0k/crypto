#set page(paper: "a4", margin: (x: 2.4cm, y: 2.2cm))
#set text(size: 11pt, lang: "en")
#set text(size: 11pt, lang: "en", font: "FiraCode Nerd Font", hyphenate: false)
#set par(justify: true, leading: 0.65em)
#set heading(numbering: none)
#show math.equation: set text(font: "Fira Math")

#import "@preview/codly:1.3.0": *
#import "@preview/codly-languages:0.1.10": *

#show: codly-init.with()

#show link: set text(fill: rgb("#0645AD"))
#show link: underline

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
  #text(size: 18pt)[Buckets, Colors, and is Eve Finding Something?]
  #v(0.25em)
  #text(size: 14pt)[Juan Pablo Sierra Useche]
]


#v(1.1cm)

#columns(2)[

  === Toy Example (that I can visualize)
  Let say I have $5$ balls, and also have $9$ colors, and I decide to paint
  buckets with all the possible combination of colors. And after I'm done,
  I throw one ball into my buckets.

  My cuestion is, if I throw the rest $4$ balls uniformly into my buckets,
  what are the chances at least one of them will be sharing colors with the
  initial ball?

  === I know
  - The total amount of buckets would be $binom(9,2)=36$.
  - The other $4$ balls can fall in $binom(9,2)-1=35$ buckets.
  - There are $binom(9-2,2) = binom(7,2) = 21$ possible buckets sharing no color.

  === None share a color
  So the probability of them not sharing a color would be the possible
  combinations of positions for the balls that don't share color with the
  first one, in relationship with all of the 4 balls combination in all the
  buckets (including the ones that share a color).
  $
  P_(9,5)("none share a color") &= frac(binom(21,4), binom(35,4)) \
  &approx 0.1143
  $

  === Sharing a color
  But because I'm interested on the probability of the sharing a color, I
  would need to have:

  $
  P_(9,5)("share a color") &= 1 - P_(9,5)("none share a color")\
  &approx 1 - 0.1143 \
  &approx 0.8857 \
  $

  === Generalization

  If I wanted to calculate the probability with $n$ amount of balls, and
  $k$ colors for my buckets, I would have the following:

  $
  P_(k,n)("none share a color") &= frac(binom(binom(k-2,2),n-1),
  binom(binom(k,2)-1,n-1)) \
  P_(k,n)("share a color") &= 1 - frac(binom(binom(k-2,2),n-1),
  binom(binom(k,2)-1,n-1)) \
  $


  === Now for real
  Sorry for the example before, I had to draw something and this was the
  best way I found to understand the relationship.

  If we change colors for prime numbers and balls for users.

  We can define that the probability of Eve finding a collision; therefore
  a public key she can factor with the one she already has, as:

  $
  P_(k,n)("find collision") &= 1 - frac(binom(binom(k-2,2),n-1),
  binom(binom(k,2)-1,n-1)) \
  $

  For $k$ prime numbers and $n$ users.


]
