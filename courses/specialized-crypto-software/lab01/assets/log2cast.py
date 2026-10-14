#!/usr/bin/env python3
# usage: log2cast.py session.log out.cast START END   (byte offsets in session.log)
import json, os, re, subprocess, sys, tempfile, time

ROWS = 38
COLS = int(sys.argv[5]) if len(sys.argv) > 5 else 80   # width at that moment
TYPE_DELAY, LINE_DELAY, PAUSE_AFTER_CMD, HOLD_END = 0.045, 0.05, 0.7, 3.0
SECRETS = [b"LabPass12345"]

src, dst, start, end = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
data = open(src, "rb").read()
hdr = data.rfind(b"Script started", 0, start)
pre = data[data.find(b"\n", hdr) + 1:start]
seg = data[start:end]
for s in SECRETS:
    pre, seg = pre.replace(s, b"*" * len(s)), seg.replace(s, b"*" * len(s))

tok = re.compile(
    rb"\x1b\[[0-9;?<>=]*[ -/]*[@-~]|\x1b[()][0-9A-Za-z]|\x1b[=>78DEHMc]"
    rb"|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\r\n|[\x00-\x1f]|[\x20-\x7e]|[\xc0-\xff][\x80-\xbf]*|[\x80-\xbf]")
chunks, t, typing, buf, line = [], 0.0, False, b"", b""
def put(b, delay):
    global t
    if b: t += delay; chunks.append((t, b))
for m in tok.finditer(seg):
    p = m.group(0)
    if typing:
        put(p, TYPE_DELAY)
        if p == b"\r\n": typing = False; t += PAUSE_AFTER_CMD
        continue
    buf += p
    if p == b"\r\n":
        put(buf, LINE_DELAY); buf = line = b""
    elif p[:1] != b"\x1b":
        line += p
        if re.search(rb"[#$] $", line):
            put(buf, LINE_DELAY); buf = line = b""; typing = True
put(buf, LINE_DELAY)

tmp = tempfile.mkdtemp(); fifo = os.path.join(tmp, "f"); os.mkfifo(fifo)
conf = os.path.join(tmp, "conf")
open(conf, "w").write("set -g status off\nset -g allow-set-title on\nset -g escape-time 0\n")
sock = ["tmux", "-L", f"l2c{os.getpid()}", "-f", conf]
def tm(*a): return subprocess.run(sock + list(a), capture_output=True).stdout
tm("new-session", "-d", "-s", "r", "-x", str(COLS), "-y", str(ROWS), f"cat {fifo}")
w = open(fifo, "wb", buffering=0)
n = 0
def feed(b):
    global n
    n += 1; mark = f"M{n}".encode()
    for i in range(0, len(b), 65536): w.write(b[i:i + 65536])
    w.write(b"\x1b]2;" + mark + b"\x07")
    for _ in range(4000):
        if tm("display-message", "-p", "-t", "r", "#{pane_title}").strip() == mark: return
        time.sleep(0.002)
def snap():
    txt = tm("capture-pane", "-p", "-e", "-t", "r").decode("utf-8", "replace").rstrip("\n").split("\n")[:ROWS - 1]
    return "\x1b[?25l\x1b[H\x1b[2J" + "\r\n".join(txt) + "\x1b[m"

feed(pre)

cy = int(tm("display-message", "-p", "-t", "r", "#{cursor_y}").strip() or 0)
cx = int(tm("display-message", "-p", "-t", "r", "#{cursor_x}").strip() or 0)

pane_lines = tm("capture-pane", "-p", "-t", "r").decode(
    "utf-8", "replace"
).split("\n")

cur = pane_lines[cy][:cx] if 0 <= cy < len(pane_lines) else ""

# Throw away the old visual terminal state.
feed(b"\x1bc\x1b[H\x1b[2J" + cur.encode())

events = [[0.0, "o", snap()]]
last = events[0][2]
for ts, b in chunks:
    feed(b); s = snap()
    if s != last: events.append([round(ts, 3), "o", s]); last = s
events.append([round(t + HOLD_END, 3), "o", last])
tm("kill-server")

with open(dst, "w", encoding="utf-8") as out:
    out.write(json.dumps({"version": 2, "width": COLS, "height": ROWS}) + "\n")
    for e in events: out.write(json.dumps(e, ensure_ascii=False) + "\n")
print(f"{dst}: {len(events)} frames, {t:.1f}s")
