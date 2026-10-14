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
  #text(size: 18pt)[Intuición del Problema]
]


#v(2.5cm)

#columns(2)[

  Todo comienza con n usuarios

  $
  U = {u_0,u_1,dots, u_(n-1)}
  $

  Para cada uno de ellos es necesario generar una llave pública respectiva
  $N_i$.Para la generación de una llave pública $N_i$ es necesario tener dos
  números primos $p_i$ y $q_i$.

  Según la situación descrita, para esta compañía, se generaron $k$ números
  primos,con $k$ acotada bajo la relación $k < 2n$. Es decir que por el
  principio de palomar, por lo menos una de las llaves públicas $N_i$ debe
  compartir uno de sus primos con $N_j$ ($N_i eq.not N_j$).

  Para calcular la probabilidad de colisión es necesario partir desde la
  creación del conjunto de llaves públicas. Y agregar progresivamente
  usuarios, y mirar que probabilidad de que haya una colisión
  ($P_(C)(n,k)$)
  teniendo en cuenta la proporción entre las posibles opciones y aquellas que
  no producen una colisión. Si estoy creando la primera llave pública, la
  probabilidad de que esta no tenga colisiones ($P_(N.C.)(1,k)$) es de $1$ y
  $P_(C)(1,k)=0$:



  $
  N &= {N_0} \
  P_(C)(1,k) &= 1 - P_(N.C.)(1,k) \
  P_(C)(1,k) &= 1 - frac(binom(k,2),binom(k,2)) \
  P_(C)(1,k) &= 1 - 1 \
  P_(C)(1,k) &= 0
  $

  Normal. Ahora, cuando se agrega una segunda llave pública, es necesario
  tener en cuenta que ahora la proporción debe tener en cuenta todos los
  elementos que comparten primos con $N_0$; luego, las opciones combinatoria
  sería entre $k-2$ de tamaño 2:

  $
  N &= {N_0, N_1} \
  P_(C)(2,k) &= 1 - P(N.C.) \
  P_(C)(2,k) &= 1 - frac(binom(k,2),binom(k,2)) dot frac(binom(k-2,2),binom(k,2))\
  $

  Y esto se va repitiendo hasta completar las llaves para todos los $n$
  usuarios, dejando la probabilidad de que Eve encuentre una colisión dentro
  del conjunto de llaves públicas. Teniendo en cuenta que si $s$


  $
  N &= {N_0, N_1, dots, N_(n-1)} \
  P_(C)(n,k) &= 1 - product_(i=0)^(n-1) frac(binom(k-2i,2),binom(k,2))\
  $



]
