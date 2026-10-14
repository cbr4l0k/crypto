// Summary of "One stego homework"
// Main source: https://simple-elegant-web.dev/blog/one_stego_homework/

#let src = "https://simple-elegant-web.dev/blog/one_stego_homework/"
#let repo = "https://github.com/cbr4l0k/stegoooo-ImHex-Plugin"
#let accent = rgb("#1f5f5b")

#set document(title: "One stego homework — summary", author: "cbr4l0k")
#set page(
  paper: "a4",
  margin: (x: 1.8cm, top: 1.7cm, bottom: 1.6cm),
  numbering: "1 / 1",
  header: context if counter(page).get().first() > 1 [
    #set text(8pt, fill: luma(110))
    One stego homework — summary #h(1fr) #link(src)[simple-elegant-web.dev/blog/one_stego_homework]
  ],
)
#set text(font: "Libertinus Serif", size: 10pt, lang: "en")
#set par(justify: true, leading: 0.55em, spacing: 0.75em)
#set heading(numbering: "1.1")
#show heading.where(level: 1): it => block(above: 1em, below: 0.6em)[
  #set text(13pt, fill: accent)
  #it
]
#show heading.where(level: 2): set text(10.5pt)
#show heading.where(level: 2): set block(above: 0.8em, below: 0.45em)
#show raw: set text(font: "DejaVu Sans Mono", size: 8pt)
#show raw.where(block: true): block.with(fill: luma(245), inset: 6pt, radius: 3pt, width: 100%)
#show link: set text(fill: accent)
#set table(stroke: 0.4pt + luma(170), inset: 4pt)
#show table: set text(8.5pt)
#show table: set par(justify: false)
#show figure.caption: set text(8.5pt)
#set quote(block: true)
#show quote: set text(style: "italic")

// compile from the repo root: typst compile --root . report/stego_summary.typ
#let img(name) = "/assets/blog/one_stego_homework/" + name

// ---------------------------------------------------------------- title
#align(center)[
  #text(18pt, weight: "bold")[One stego homework]\
  #v(-0.2em)
  #text(11pt, fill: luma(80))[Hiding a pseudo-random string in a BMP image — summary of work and design]\
  #v(0.2em)
  #text(9pt)[
    Main source: #link(src) · Code, plugin and example project: #link(repo)
  ]
]

#block(fill: accent.lighten(90%), inset: 8pt, radius: 3pt, width: 100%)[
  #set text(9pt)
  All content below is condensed from the blog post #link(src)["One stego homework"]; quotes are
  taken verbatim from it and all figures are screenshots published there.
]

= The assignment

#grid(columns: (1fr, 1.25fr), gutter: 12pt,
  ```md
  Методом lsb
  необходимо встроить двоичную псевдослучайную строку
  встроить таким образом, чтобы метрики PSNR и SSIM были валидными
  psnr >= 40
  SSIM ~1, нормальная метрика 0.95 - 0.97
  ```,
  [
    Embed a pseudo-random binary string into a BMP image with the *LSB* method, so that the
    quality metrics hold: *PSNR ≥ 40 dB* and *SSIM ≈ 1* (0.95–0.97 is normal). Beyond the
    minimum, the author also covered the *YCbCr* colour model and the *F5* embedding method,
    after a Black Hat Asia 2014 talk on advanced steganography, to
    #quote(block: false)[add as many concepts from the class that I would not be able to learn otherwise.]
  ],
)

= Theoretical background

== BMP file format
A BMP is a 14-byte file header, then an info header, then the pixel array. The usual info header
(`BITMAPINFOHEADER`) is 40 bytes long, but the test image had a header size of `7C 00 00 00` = 124,
a *BITMAPV5HEADER*.

Decoding it gave: `"BM"` signature, pixel offset `0x8A` = 138, *1280 × 960 px*, *24-bit*,
`BI_RGB` (no compression), 3,686,400 bytes of pixel data, RGBA masks, `PROFILE_EMBEDDED`
colour space, and a *456-byte ICC profile* after the pixels (this explains the extra bytes at the
end of the file). Two layout rules matter when you edit raw bytes:

- *BGR order:* the RGB pixel (120, 80, 200) is stored as `C8 50 78`.
- *Row padding:* rows are padded to a multiple of 4 bytes, `padded = (row_size + 3) & ~3`.
  For 1280 px, 1280 × 3 = 3840 is already aligned, #quote(block: false)[however, an implementation
  should not assume that this will always be the case.]

== Colour models
*RGB(A)* stores one byte per channel (24 or 32 bits per pixel). *YCbCr* splits a pixel into
luminance (Y) and two chroma differences (Cb, Cr). JPEG compresses in YCbCr because the eye is
more sensitive to brightness than to colour. This is why F5 works on JPEG data, not on RGB bytes.

== LSB embedding
Changing the last bit of a channel byte moves its value by at most 1 (e.g. 154 → 155), so each
colour byte can hold one message bit:

```python
encoded_byte = (original_byte & 0xFE) | secret_bit   # hide
secret_bit   = encoded_byte & 0x01                   # retrieve
```

The limitation is that the carrier is fragile. BMPs are rarely shared; PNG and JPEG are, and lossy
compression wipes out the LSBs. F5 was designed for this case.

== F5 (Westfeld)
JPEG pipeline: RGB → YCbCr → 8×8 blocks → DCT → quantization → Huffman. #quote(block: false)[F5
works around the quantized DCT coefficients part of that process.] Its main ideas:

- *Parity with sign:* positive coefficients encode odd→1, even→0; negative ones use the opposite
  rule. To flip a bit, F5 moves the coefficient's *absolute value* one step towards zero
  (5 → 4, −5 → −4). When ±1 becomes 0 (*shrinkage*), those bits are embedded again.
- *Matrix encoding:* hide $k$ bits in $n = 2^k - 1$ coefficients while changing *at most one*.
  For $k = 2$: $x_1 = a_1 ⊕ a_3$, $x_2 = a_2 ⊕ a_3$. Larger $k$ means fewer
  changes but less capacity.
- *Permutative straddling:* a key-seeded pseudo-random permutation decides the order in which
  coefficients are visited, so changes are spread across the image. The coefficients themselves
  are not moved.

== Quality metrics
#grid(columns: (1fr, 1fr), gutter: 12pt,
  [
    $ "MSE" = 1/N sum (x_i - y_i)^2 $
    $ "PSNR" = 10 log_10 (255^2 / "MSE") " dB" $
    Higher is better; identical images give $"MSE" = 0$, so PSNR $= infinity$.
    Example: $"MSE" = 0.5 => "PSNR" approx 51.14$ dB.
  ],
  [
    $ "SSIM" = ((2 mu_x mu_y + C_1)(2 sigma_(x y) + C_2)) / ((mu_x^2 + mu_y^2 + C_1)(sigma_x^2 + sigma_y^2 + C_2)) $
    Compares luminance, contrast and structure of local windows; 1 means identical.
    #quote(block: false)[PSNR: how much did the pixel values change? SSIM: how similar does the
    structure of the image remain?]
  ],
)

= Design of the implementation

The first plan was Rust, but after the BMP tutorial the author switched to *ImHex* and built
a plugin with *11 nodes for the Data Processor* view.

== Architecture: three layers
#table(columns: (auto, auto, 1fr), align: (left, left, left),
  table.header[*Layer*][*Where*][*Responsibility*],
  [Entry point], [`plugin_stegoooo.cpp`], [`IMHEX_PLUGIN_SETUP` calls one `registerXxxxNodes()` per node file.],
  [Nodes], [`content/nodes/`], [Node classes, registered under the "Stegoooo" category of the right-click menu.],
  [Helpers], [`content/helpers/`], [Plain C++ with no ImHex dependency: decoding (`stb_image`, `STBI_ONLY_BMP`), colour conversion, LSB, F5, metrics, BMP encoder, RNG.],
)

Key design decisions:

- *Images travel as raw BMP buffers.* Ports can only be `Buffer`, `Integer` or `Float`, so each
  node calls `decodeImage()`, which rejects anything without the `BM` signature. This adds some
  overhead but keeps the graph simple, and the tool is meant for analysis.
- *Separate processing and rendering.* `process()` runs on the worker thread and writes
  `m_pending…` results under a mutex. `drawNode()` picks them up on the UI thread, so the GUI does
  not freeze. `reset()` is not overridden on purpose; overriding it once left the RGB node blank.

== The nodes
#table(columns: (auto, 1fr), align: (left, left),
  table.header[*Node(s)*][*What it does / design choice*],
  [Split RGB / Split YCbCr], [Output 3 channel buffers plus width and height. Grayscale or colorized preview. YCbCr uses full-range BT.601 (same as JPEG), with +128 on the chroma channels.],
  [LSB hide / retrieve], [Only R, G and B are used (alpha is ignored). A 4-byte little-endian length header comes first, and bits are written MSB first. Retrieve rejects lengths larger than the capacity.],
  [F5 hide / retrieve], [The key is *Quality* (1–90), *Password* (seed for the permutation) and *Channels* (Y only, or Y+Cb+Cr). The encoder picks the largest $k$ that fits, and the header stores length and $k$ (embedded with $k=1$).],
  [JPEG quantize], [Same squash and quantization as F5 but with no message. Use it as the PSNR reference to measure F5 on its own.],
  [PSNR / SSIM], [PSNR over RGB, with differences computed as `double` (a `u8` subtraction would wrap 3 − 4 to 255). SSIM on Y, 8×8 windows, step 4, standard $C_1$ and $C_2$, averaged over all windows.],
  [Save as BMP], [Hand-written 24-bit encoder: 14 + 40-byte headers, bottom-up rows, BGR, 4-byte row padding.],
  [Random bytes], [`std::random_device`, up to 1 MiB, hex or raw. Bytes are generated only on create, resize or Regenerate, *never in `process()`*, and are saved with the project.],
)

== LSB and F5 details
LSB capacity is $(W times H times 3) / 8 - 4$ bytes. For the 1280 × 960 image that is *460,796 bytes*.
A 3430-byte random string uses about 0.74 % of it, which is the first 9,158 pixels.

F5 lives inside JPEG, but the assignment is limited to BMP, so the plugin runs the algorithm on a
*JPEG-style quantized version* of the image and saves the result as a BMP:

```md
BMP cover -> squash to 16..239 -> YCbCr -> 8x8 DCT -> quantize -> F5 -> rebuild pixels -> stego BMP
```

Pixels are squashed into 16..239 so that ringing around edges does not clip when the image is
rebuilt, because clipping would corrupt the coefficients. After rebuilding, the node recomputes
every block the same way retrieve would, and re-rounds any block that does not match. Finally it
runs a full retrieve on its own output and throws an error if the message does not come back
exactly. It reports $k$, the number of changes, the shrinkage and the *embedding efficiency*
(bits per change).

#quote[This is a teaching version of F5. A BMP whose 8x8 blocks sit perfectly on a JPEG
quantization grid is a known giveaway (JPEG compatibility steganalysis).]

= Experimental results

The test photo was converted to BMP with `magick` and loaded through ImHex's `read` + `size`
nodes. The LSB graph (random bytes → LSB hide → PSNR/SSIM → LSB retrieve) meets both
requirements: *PSNR ≥ 40 dB and SSIM ≈ 1*, and the message comes back unchanged.

#figure(image(img("brocoli_02.png"), width: 100%),
  caption: [Full LSB workflow in the ImHex Data Processor, with PSNR and SSIM results (source: #link(src)[blog post]).])

#figure(image(img("brocoli_04.png"), width: 100%),
  caption: [Full F5 workflow. The payload is smaller because F5 has less capacity.])

F5 needs a smaller payload, and its PSNR is *much lower* than with LSB, because
#quote(block: false)[one small change in the Luma represents way more changes in the RGB plane.]
To retrieve the message, *quality*, *password* and *channels* must match the values used for
hiding. The values read from the screenshots above:

#align(center, table(columns: 5, align: center,
  table.header[*Method*][*Payload*][*PSNR (dB)*][*SSIM*][*Requirement*],
  [LSB], [1 MiB random (2,097,152 B hex, 59.3 % of capacity)], [53.41], [0.9982], [met],
  [F5 (q = 75, Y only, $k = 4$)], [12,345 B random (24,690 B hex), 2.35 bits/change], [30.19], [0.9665], [PSNR not met],
))

== Statistical trace of LSB embedding
ImHex's byte-distribution view separates the three images clearly:

#figure(image(img("brocoli_08.png"), width: 62%),
  caption: [Byte distributions of the original, LSB and F5 images, labelled (source: #link(src)[blog post]).])

- *F5:* the lowest and highest values are much less frequent. This comes from the 16..239
  squash, not from the hidden message.
- *LSB:* the histogram has "dents". Embedding moves values back and forth inside pairs (100↔101,
  102↔103, …), which evens out the count within each pair while neighbouring pairs still differ.
  This is the pattern that pairs-of-values steganalysis looks for.

= Conclusions

- The required task is done: a pseudo-random string (from `std::random_device`) is embedded with
  LSB into a 24-bit BMP and recovered exactly, with *PSNR ≥ 40 dB and SSIM ≈ 1*.
- The work goes further than required: an ImHex plugin with 11 nodes for BMP analysis, RGB and
  YCbCr channel views, a teaching version of F5 with matrix encoding, permutative straddling and
  self-verification, and PSNR/SSIM nodes.
- Takeaways: LSB leaves little numeric distortion but has a visible statistical fingerprint
  and does not survive compression. F5 is built for the JPEG domain, but when it is simulated
  inside a BMP it lowers PSNR and adds its own detectable traces.

#v(0.5em)
#align(center, text(8.5pt, fill: luma(100))[
  Source: #link(src) — Code: #link(repo)
])
