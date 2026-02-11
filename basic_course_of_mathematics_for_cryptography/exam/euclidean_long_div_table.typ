#import table: cell

#let a = 30pt
#let b = 30pt

#set page(flipped: true, margin: (x: a, y: b))
#set table.cell(stroke: 0.6pt, inset: 22pt)

#let n = 10
#let cols = ((1fr,) * n)

#table(
  columns: cols,
  align: center,

  // Header repeats automatically across page breaks
  table.header(repeat: true,
  cell(inset: 6pt, text()[$g(x)$]),
  cell(inset: 6pt, text()[$h(x)$]),
  cell(inset: 6pt, text()[$q(x)$]),
  cell(inset: 6pt, text()[$r(x)$]),
  cell(inset: 6pt, text()[$s(x)$]),
  cell(inset: 6pt, text()[$s_1(x)$]),
  cell(inset: 6pt, text()[$s_2(x)$]),
  cell(inset: 6pt, text()[$t(x)$]),
  cell(inset: 6pt, text()[$t_1(x)$]),
  cell(inset: 6pt, text()[$t_2(x)$]),
),
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
[], [], [], [], [], [], [], [], [], [],
)
