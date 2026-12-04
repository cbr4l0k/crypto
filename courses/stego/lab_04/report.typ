#let accent = rgb("#1f5f5b")

#set document(title: "DPI tools against hidden data", author: "cbr4l0k")
#set page(
  paper: "a4",
  margin: (x: 1.8cm, top: 1.7cm, bottom: 1.6cm),
  numbering: "1 / 1",
  header: context if counter(page).get().first() > 1 [
    #set text(8pt, fill: luma(110))
    DPI tools against hidden data #h(1fr) Lab 4 — Specialized crypto software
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

// compile from this folder: typst compile report.typ

// verdict labels used in all result tables
#let det = text(fill: rgb("#1a7f37"), weight: "bold")[Detected]
#let part = text(fill: rgb("#9a6700"), weight: "bold")[Partially]
#let miss = text(fill: rgb("#b42318"), weight: "bold")[Not detected]

// ---------------------------------------------------------------- title
#align(center)[
  #text(18pt, weight: "bold")[DPI tools]\
  #v(-0.2em)
  #text(11pt, fill: luma(80))[Testing 4 DPI tools in the 3 studied
  categories]\
  #v(0.2em)
]

#block(
  breakable: false,
  width: 100%,
  inset: 8pt,
  radius: 3pt,
  stroke: 0.6pt + rgb("#b42318"),
  fill: rgb("#fdf3f2"),
)[
  *Disclaimer.* Everything in this report comes from a *really small* sample:
  one photo (with two stego versions), one 12-second audio clip and one pair of
  network captures. All the hidden data was made with my own tools, so I knew
  every hiding method in advance, and I wrote the Suricata rules and set the
  Kitsune alarm line using my own files. The verdicts and conclusions are
  therefore biased towards these files and these methods. They describe what
  happened in this lab, not how accurate these tools are in general.
]

= The assignment

The task was:

#block(inset: (left: 1em))[
  _Investigate 4 DPI (Deep Packet Inspection) tools for each of the 3 areas
  (image, audio, network). At least one tool in each area should utilize
  neural networks. Use your own files from previous labs as the DPI test data._
]

DPI means looking _inside_ the data, not only at its name or its type. For a
picture this means the pixel values, for a sound file the audio samples, and
for network traffic the packet headers and contents. The goal of a DPI tool,
in this lab, is to notice that some data is hidden where it should not be.

So the question of this lab is simple: *if I hide data with my own tools from
earlier labs, which DPI tools can find it?* To answer it, I ran 12 tools (4 per
area) on my own files and compared what they say about a clean file and about
the same file with hidden data.

= Test data

Every test uses a pair of files: a *cover* (the clean original) and a
*stego* file (the same content with hidden data inside). Having both lets me
see if a tool really reacts to the hidden data, or if it just reacts to the
file in general.

#table(
  columns: (auto, auto, auto, 1fr),
  table.header([*Area*], [*Cover*], [*Stego*], [*How the data was hidden*]),
  [Image], [`pan.bmp`\ 3072×3072 photo], [`hidden_pan.bmp`],
  [My ImHex plugin, *LSB method*: a 4-byte length, then the message, written
  into the lowest bit of each red, green and blue value. The message is
  2 MiB of hexadecimal text.],
  [Image], [same], [`hidden_f5_pan.bmp`],
  [My ImHex plugin, *F5 method*: changes the JPEG-style 8×8 block values with
  a password, then saves the picture again as BMP.],
  [Audio], [`sample-12s.wav`\ 12.8 s, 16-bit stereo], [`sample-12s_hidden.wav`],
  [My ImHex plugin, *LSB method*: the same idea, one bit in each audio sample.
  The message is 140,000 hexadecimal characters.],
  [Network], [`cover.pcapng`\ normal traffic], [`stego.pcapng`],
  [My lab 3 *covert channel*: each character of a 754-character message is
  hidden in the *size* of a UDP packet and in its *source port*. The packet
  contents are only random bytes.],
)

To know what each tool _should_ find, I first measured the real changes:

- *LSB image:* 29.6% of all colour values changed, and only in the lowest
  bit. The changes cover the top 60% of the picture, where the message is.
- *F5 image:* 95.8% of the colour values changed, in all bits. F5 works on the
  8×8 blocks, so saving the result back to BMP touches almost every pixel.
- *Network:* the stego capture is the traffic of my lab 3 client and server.
  My own `decode` function from lab 3 gets all 754
  characters back from it. As the clean example I recorded normal traffic on
  the same setup: DNS lookups, web requests and simple UDP messages.

= Methodology

This section explains how I chose the tools, how I ran them, and how I
judged their results.

== Choosing the tools

For each area I picked 4 different, well-known tools that work in different
ways, so that the results can be compared:

- *Signature tools* look for known patterns, like a ZIP file header or a known
  network protocol. They are fast but only find what they already know.
- *Statistical tools* measure the data, for example how often a bit is 0 or 1,
  and look for numbers that are not natural.
- *Extraction tools* know a hiding method and try to read the message out.
- *Neural networks* learn from examples what clean and hidden data look like.

For the neural networks I searched for ready-made, open-source tools with
already-trained models, so that I did not need to build my own detector.
Where a pretrained model did not exist or did not work, I say so.

== Running the tools

Most of the tools, including all the neural networks and all the network
tools, ran inside containers. The network traffic was also produced and
recorded in containers.

Each tool ran on the cover and on the stego files with the same settings. I
saved the full output of every run in an `outputs/` folder, and each area
has a script that runs everything again with one command.

== Reading the results

For each tool and each stego file I give one of three verdicts, by comparing
what the tool says about the stego file with what it says about the cover:

- #det: the tool clearly flags the stego file and not the cover.
- #part: the tool shows something unusual, but a person has to read it,
  it also flags the cover, or it only works after I help it.
- #miss: the stego file looks the same as the cover.

A *false alarm* is when a tool flags the clean cover. A tool that flags
everything is as useless as one that flags nothing, which is why a tool with a
false alarm can get at most #part. The result tables below show the verdict
for every stego file, with the numbers behind it.

= Results

The three areas follow the same path. First I explain what a detector has to
notice in that area. Then a table gives the verdict for each stego file, with
the cover result next to it for comparison. Last, I go through the tools in
the same order as the table, from the simplest (signature) to the most
advanced (neural network).

== Image

The two stego images hide data in very different ways. The *LSB image*
changes only the lowest bit of the colour values. The picture looks the same,
but the 0s and 1s in that bit no longer follow a natural pattern. The *F5
image* changes the 8×8 blocks instead, so the changes are spread over all the
bits and look like normal noise. A detector only needs to look at the lowest
bit to catch the LSB image, while F5 is much harder.

#table(
  columns: (auto, auto, auto, 1fr, 1fr, 1fr),
  table.header([*Tool*], [*Type*], [*NN*], [*Cover*], [*LSB image*], [*F5 image*]),
  [Binwalk\ (+ ExifTool)], [signature], [no], [68 matches, e.g. copyright text],
  [#miss\ 56 matches, no message], [#miss\ 60 matches, no message],
  [zsteg], [signature], [no], [a few random short strings],
  [#det\ found the hidden text], [#miss\ random short strings],
  [StegExpose], [statistical], [no], [score 0.001], [#det\ score 0.472],
  [#miss\ score 0.001],
  [Aletheia\ EfficientNet-B0], [neural network], [*yes*],
  [*false alarm*\ LSB model 0.67,\ F5 model 0.84],
  [#part\ LSB model 0.89,\ F5 model 0.83],
  [#part\ LSB model 0.00,\ F5 model 1.00],
)

*Binwalk* is the simplest check. It looks for known file headers (ZIP, PNG,
…) hidden inside a file. It found dozens of matches in all three files, the
clean one too, so these matches do not point to hidden data. My message has
no file header, so there is nothing for Binwalk to find. As an extra check,
*ExifTool* read the file headers: the stego files have a simpler BMP header
than the original, because my plugin saved them again. This shows the file was
edited, but it does not prove that data is hidden.

*zsteg* goes one step further: it reads the lowest bits of the pixels in many
orders and checks if the result looks like text or a known file. My LSB
message is plain text in the lowest bits, so zsteg shows it directly. In the
F5 image the message is not in the lowest bits, and zsteg only finds random
short strings, like in the clean photo.

*StegExpose* does not try to read the message. It combines four statistical
tests that measure how natural the lowest bits are into one score, and flags
a file above 0.2. It flags the LSB image clearly (0.47) and leaves the cover
and the F5 image alone (0.001 each), because F5 does not use the lowest bits.
It even estimates the size of the hidden message: 1.8 million bytes, close to
the real 2.1 million.

*Aletheia* is a steganalysis toolkit with neural networks (EfficientNet-B0)
already trained on thousands of photos. It does not have one model for
everything: each model learns one hiding method. I used two of them, one
trained for LSB and one trained for F5 (nsF5), and ran both on all three
images. The network only reads squares of 512×512 pixels, so Aletheia cuts
each 3072×3072 picture into 36 squares, scores every square and gives the
average. Each score goes from 0 to 1, and above 0.5 means "hidden data".
Reading the scores model by model:

- The *LSB model* gives 0.89 to the LSB image and 0.00 to the F5 image, which
  is what it should do. But it also gives 0.67 to the clean photo.
- The *F5 model* gives 1.00 to the F5 image, but also 0.83 to the LSB image
  and 0.84 to the clean photo, so for this model the clean photo looks as
  suspicious as the LSB image.

So each model does flag "its" stego file, which is why the verdict is not
#miss. But both models also flag the clean photo, so their "yes" means nothing
on its own: a false alarm limits the verdict to #part. The models were trained
on other photos, and the F5 model on real JPEG files, not on BMP files like
mine.

I also tried the statistical tests SPA (Sample Pair Analysis, which looks at
pairs of neighbouring pixel values) and RS (Regular–Singular, which checks if
flipping the lowest bit makes small groups of pixels smoother or rougher) from
Aletheia, on a 512×512
square from the middle of each picture: they detect the LSB image and miss the
F5 image, like StegExpose.

*In short:* simple LSB hiding is easy to find. F5 passes every tool that looks
at the lowest bits. The neural network reacts to both, but its false alarm on
the clean photo means its answer cannot be trusted alone.

== Audio

The audio file uses the same LSB idea as the LSB image: one bit of the
message goes into the lowest bit of each audio sample. Each sample has 16
bits, so it changes by at most 1 step out of 65,536, and nobody can hear the
difference. The sound stays the same, so a detector has to look at the lowest
bit itself.

#table(
  columns: (auto, auto, auto, 1fr, 1fr),
  table.header([*Tool*], [*Type*], [*NN*], [*Cover*], [*Stego*]),
  [Binwalk], [signature], [no], [nothing], [#miss\ nothing],
  [SoX `stats`], [statistical], [no], [normal values], [#miss\ same values],
  [stego-lsb (WavSteg)], [extraction], [no], [no valid message],
  [#part\ all 140,000 bytes recovered, after my fix],
  [audio-steganograph CNN], [neural network], [*yes*], [clean (0.494)],
  [#miss\ clean (0.494, same as cover)],
)

*Binwalk* finds nothing in either file: the message is spread over single
bits, so there is no file header to find.

*SoX* is a common audio program, and its `stats` command prints the volume,
the peaks and similar values. Because the sound does not change, these values
stay the same. Only two values move by one step, which is normal noise.

*stego-lsb* takes the opposite approach: instead of measuring the sound, it
reads the lowest bit of every sample and puts the bits together into bytes.
It needed one small fix: my plugin uses the first byte of each 16-bit sample,
and the tool used the second one. After this fix, and knowing the message
length, it recovered the exact message (checked with a hash). But on its own,
with its normal settings, the tool found nothing: it only worked because I
changed which byte it reads and told it how long the message is. That is why
the verdict is #part and not #det.

The neural network comes from the open-source project *audio-steganograph*.
It turns the sound into a spectrogram (a picture of the frequencies over time)
and classifies it with a pretrained CNN of 6.4 million weights. It gives both
files the same score, just under 0.5, so it calls *both clean*. The model was
trained on music with a different LSB method (random positions and a changing
number of bits), and it only looks at part of the sound (2–8 kHz, about the
first 2.5 seconds).

*In short:* LSB hiding in audio is invisible to signature and volume checks,
and the pretrained neural network missed it too. Only the tool that knows the
exact method found the message.

== Network

Here the hidden data is not inside the packets at all: the packet contents are
random bytes. The message is in the headers, in the size of each UDP packet
and in its source port. So a detector cannot find it by reading the contents.
It has to notice the pattern of the traffic: how many packets, from which
ports, with which sizes.

#table(
  columns: (auto, auto, auto, 1fr, 1fr),
  table.header([*Tool*], [*Type*], [*NN*], [*Cover*], [*Stego*]),
  [nDPI (NFStream)], [signature], [no], [DNS, HTTP, Unknown],
  [#miss\ all "Unknown"],
  [tshark], [statistical], [no], [normal DNS, web and UDP traffic],
  [#part\ 756 packets to port 3000 from 531 different ports],
  [Suricata + my rules], [signature], [no], [0 alerts], [#det\ 10 alerts],
  [Kitsune], [neural network], [*yes*], [0 of 595 packets],
  [#det\ 757 of 757 packets flagged],
)

*nDPI* recognises applications such as DNS, HTTP or video calls by their
content. My channel is a custom program it does not know, so it calls it
"Unknown", the same label it gives to part of the normal traffic. It has no
check for hidden channels.

*tshark* is Wireshark for the terminal. It lists the protocols, the
conversations and the packet sizes, which is exactly the pattern that matters
here. In the stego capture a person can see that something is strange:
hundreds of tiny conversations to the same port, each from a different source
port. But tshark does not raise an alarm by itself, so the verdict is #part.

*Suricata* is a real intrusion detection system that checks traffic against
rules. I wrote 3 rules for my channel: the 51-byte start packet, a burst of
small packets from ports 40001–41071 to port 3000, and the empty end packet.
It found the channel with 10 alerts and gave no alerts on the clean traffic.

It only works because I already knew what the channel looks like, but I still
mark it #det and not #part, unlike stego-lsb in the audio part. The difference
is how each tool is meant to be used. Writing new rules is the normal way to
use Suricata: in a network that is being watched, analysts add rules as soon as
they learn about a new attack or hiding method, and the tool runs with them
from then on. With stego-lsb I had to change how the tool itself reads the
file and tell it the message length, which is not how it is meant to work.

*Kitsune* is an open-source network anomaly detector built from small neural
networks called autoencoders. It does not need examples of hidden traffic: it
learns what _normal_ traffic looks like and gives every packet an "unusual"
score. I trained it on the first 1,101 clean packets and set the alarm line at
the highest score of the next 595 clean packets (3.2). Every one of the 757
stego packets scored above the line (between 5.9 and 102). Because the alarm
line was set from those 595 clean packets, their 0 alarms are expected and do
not measure the real false-alarm rate.

#figure(
  image("network/outputs/kitsune_rmse.png", width: 92%),
  caption: [Kitsune score for every packet: training, clean packets, then the
  covert channel. The dashed line is the alarm line.],
)

*In short:* a tool that names applications (nDPI) does not look for hidden
channels. Custom rules work only for a channel you already know. Kitsune
flagged the channel without any rules, but "unusual" is not the same as
"hidden message": the clean and stego traffic also come from different programs.

= Summary

The table puts the 12 tools together, in the same order as above.

#table(
  columns: (auto, auto, auto, auto, 1fr),
  table.header([*Area*], [*Tool*], [*Type*], [*NN*], [*Verdict*]),
  [Image], [Binwalk (+ ExifTool)], [signature], [no], [LSB: #miss, F5: #miss],
  [Image], [zsteg], [signature], [no], [LSB: #det, F5: #miss],
  [Image], [StegExpose], [statistical], [no], [LSB: #det, F5: #miss],
  [Image], [Aletheia EfficientNet-B0], [neural network], [yes],
  [LSB: #part, F5: #part (false alarm on the cover)],
  [Audio], [Binwalk], [signature], [no], [#miss],
  [Audio], [SoX stats], [statistical], [no], [#miss],
  [Audio], [stego-lsb], [extraction], [no], [#part (only after my fix)],
  [Audio], [audio-steganograph CNN], [neural network], [yes], [#miss],
  [Network], [nDPI], [signature], [no], [#miss],
  [Network], [tshark], [statistical], [no], [#part (read by a person)],
  [Network], [Suricata + my rules], [signature], [no], [#det (rules made for it)],
  [Network], [Kitsune], [neural network], [yes], [#det (as "unusual traffic")],
)

Counting every stego file, the 12 tools made 16 tests (the image tools ran
on two stego files). The result is 4 #det, 4 #part and 8 #miss. Only one
test was detected without already knowing the hiding method: Kitsune on the
network traffic. The other three (zsteg and StegExpose on the LSB image, and
Suricata) are tools built for LSB or rules written for my channel.

= Conclusions

Looking at the three areas together, five lessons stand out.

+ *Signature tools are not enough.* Binwalk and nDPI find known files and
  known protocols. My hidden data has no header and no known protocol, so they
  found nothing in every test.
+ *Simple LSB hiding in images is easy to catch.* zsteg read the message and
  StegExpose saw the changed bits. A smarter method like F5 passed all of them.
+ *Neural networks are not magic.* The pretrained image model gave a false
  alarm on my clean photo, and the pretrained audio model missed the message
  completely. Both were trained on different files, and partly on different
  hiding methods, than mine. A neural network is only as good as the examples
  it learned from.
+ *Kitsune worked best of the three neural networks*, because it only needs
  normal traffic to learn from, and my channel produces very unusual traffic.
+ *Knowing the method beats everything.* stego-lsb and my Suricata rules
  found the data with no doubt, but only because I knew exactly how it was
  hidden. Against an unknown method, the general tools are much weaker.

#pagebreak()

= How the files are organised

Everything for this lab is in one folder. The report sits at the top, and each
area has its own folder with the same layout:

```
lab_04/
├── report.typ, report.pdf   this report
├── image/
├── audio/
└── network/
    ├── data/       the test files (cover and stego)
    ├── scripts/    one script per tool, plus one that runs everything
    └── outputs/    the raw output of every tool run
```

- *`data/`* holds the files that were tested. The three BMP images are not
  included because of their size: `image/scripts/fetch_images.sh` downloads
  them from my ImHex plugin repository
  (#link("https://github.com/cbr4l0k/stegoooo-ImHex-Plugin/tree/master/exercise")[`stegoooo-ImHex-Plugin/exercise`])
  and checks that they are the exact files I tested. The main image script does
  this automatically. In `image/`, `crops/` has the 512×512 middle squares used
  for SPA and RS (the scripts also make lossless PNG copies of the BMPs,
  because some tools only read PNG). In
  `network/`, `source/` is a copy of my lab 3 client, server and settings.
- *`scripts/`* has everything needed to repeat the tests. Running the main
  script again rebuilds all of `outputs/`.
- *`outputs/`* is the evidence: every number in this report was copied from
  these files. `verification.txt` in each area is a final check that the saved
  results are complete and match the numbers expected.
- The downloaded tools, pretrained models and Python environments are not
  included because of their size. The scripts download them again on the
  first run, into the hidden folders `.cache/` and `.venv/`.

#table(
  columns: (auto, auto, 1fr),
  table.header([*Area*], [*Tool*], [*Result file (in `outputs/`)*]),
  table.cell(rowspan: 5)[Image\ #text(7.5pt)[`bash scripts/run_all.sh`]],
  [Binwalk + ExifTool], [`binwalk.txt`],
  [zsteg], [`zsteg.txt`],
  [StegExpose], [`stegexpose.txt`],
  [Aletheia EfficientNet-B0], [`aletheia_nn.txt`],
  [Real changes, SPA / RS], [`ground_truth.txt`, `aletheia_statistical.txt`],
  table.cell(rowspan: 4)[Audio\ #text(7.5pt)[`scripts/run.sh`]],
  [Binwalk], [`binwalk.txt`],
  [SoX], [`sox.txt`],
  [stego-lsb], [`stegolsb.txt`],
  [audio-steganograph CNN], [`pretrained_nn.txt`],
  table.cell(rowspan: 5)[Network\ #text(7.5pt)[`bash scripts/run_all.sh`]],
  [nDPI (NFStream)], [`nfstream.txt`],
  [tshark], [`tshark.txt`],
  [Suricata], [`suricata.txt` (my rules: `scripts/channel.rules`)],
  [Kitsune], [`kitsune.txt`, `kitsune_rmse.png`],
  [Message check], [`decode.txt` (lab 3 `decode` on the capture)],
)

Each command runs from inside its area folder. The network captures were made
with `scripts/capture.sh`; the main network script reuses them instead of
recording new traffic.
