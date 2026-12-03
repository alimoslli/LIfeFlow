"""The Flockmind vlog editor: cuts, speed ramps, a virtual 9:16 camera over the 2940x1912 screen, stacked crops, captions.
Every shot renders to out/shots/<id>.mp4 (resumable: an existing shot is skipped; delete it to redo).
  python3 -I edit/edit.py <workdir> [shot ids...]
Sources: rec1/rec2/rec3 (Ali's recordings, cleaned per frame by clean.py) and the synthetic screens (syn/<name>/<name>.mp4)."""
import json
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clean  # noqa: E402
from shots import SHOTS, OPENING, CAPTION_FONT  # noqa: E402

WORK = sys.argv[1]
ONLY = set(sys.argv[2:])
FPS, OW, OH, SW, SH = 30, 1080, 1920, 2940, 1912
SRC = {
    "rec1": (WORK + "/../vlog_src/rec.mov", 60), "rec2": (WORK + "/../vlog_src/rec2.mov", 60), "rec3": (WORK + "/../vlog_src/rec3.mov", 60),
    **{k: (f"{WORK}/syn/{k}/{k}.mp4", 30) for k in ["morning", "needs", "codexclip", "eggs", "opening", "settle"]},
}
OUT = WORK + "/out/shots"
os.makedirs(OUT, exist_ok=True)


class Reader:
    """Sequential frames of a source from time t0, at its own frame rate (VFR recordings are made constant)."""

    def __init__(self, src, t0, t1):
        path, self.fps = SRC[src]
        self.t0 = max(0.0, t0)
        self.p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{self.t0:.4f}", "-i", path, "-t", f"{t1 - self.t0 + 0.2:.3f}",
                                   "-vf", f"fps={self.fps}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE, bufsize=10 ** 8)
        self.i, self.cur = -1, None

    def at(self, t):
        want = max(0, int(round((t - self.t0) * self.fps)))
        while self.i < want:
            buf = self.p.stdout.read(SW * SH * 3)
            if len(buf) < SW * SH * 3:
                break
            self.cur = np.frombuffer(buf, np.uint8).reshape(SH, SW, 3); self.i += 1
        return self.cur

    def close(self):
        self.p.kill()


def interp(keys, t):
    """keys: [(t, v...)] -> values at t, eased (smoothstep) between keys; a key with 'cut' jumps."""
    if t <= keys[0][0]:
        return keys[0][1:]
    for a, b in zip(keys, keys[1:]):
        if t < b[0]:
            if len(b) > 4 and b[-1] == "cut":
                return a[1:5]
            k = (t - a[0]) / (b[0] - a[0]); e = k * k * (3 - 2 * k)
            n = min(len(a), len(b), 5)
            return tuple(a[i] + (b[i] - a[i]) * e for i in range(1, n))
    return keys[-1][1:5]


def srcmap(m, t):
    """m: [(t_out, t_src)] piecewise linear."""
    for a, b in zip(m, m[1:]):
        if t <= b[0]:
            return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0])
    return m[-1][1] + (t - m[-1][0]) * (m[-1][1] - m[-2][1]) / (m[-1][0] - m[-2][0])


def camera(fr, cx, cy, h, ow=OW, oh=OH):
    w = h * ow / oh
    cx = min(max(cx, w / 2), SW - w / 2); cy = min(max(cy, h / 2), SH - h / 2)
    s = oh / h
    src = fr
    if s < 0.8:  # pre-shrink so the resample doesn't alias
        src = cv2.resize(fr, (SW // 2, SH // 2), interpolation=cv2.INTER_AREA); s *= 2; cx /= 2; cy /= 2
    M = np.array([[s, 0, ow / 2 - cx * s], [0, s, oh / 2 - cy * s]], np.float32)
    return cv2.warpAffine(src, M, (ow, oh), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


FONT = ImageFont.truetype(CAPTION_FONT, 56)


GOLD = (255, 207, 63, 255)  # the app's golden egg (#ffcf3f): one key word per caption, marked *like this* in shots.py
SAFE_RIGHT = OW - int(OW * 0.12)  # keep clear of the Reels/TikTok buttons on the right


def wrap(text, max_w=OW - 60):
    """One line when it fits; else two, broken after the punctuation (or the space) nearest the middle."""
    if FONT.getlength(text.replace("*", "")) <= max_w:
        return text
    cuts = [i for i, c in enumerate(text) if c == " "]
    punct = [i for i in cuts if text[i - 1] in ",.:"]
    i = min(punct or cuts, key=lambda i: abs(i - len(text) / 2))
    return text[:i] + "\n" + text[i + 1:]


def runs(line):
    """'it tells you *exactly*' -> [('it tells you ', white), ('exactly', gold)]"""
    out = []
    for k, part in enumerate(line.split("*")):
        if part:
            out.append((part, GOLD if k % 2 else (255, 255, 255, 255)))
    return out


def caption_layer(text):
    """White vlog caption with a soft shadow (one word may be gold), as an RGBA image (cached); a long line wraps onto two."""
    pad, lines = 40, wrap(text).split("\n")
    asc, desc = FONT.getmetrics(); lh = asc + desc + 10
    widths = [FONT.getlength(l.replace("*", "")) for l in lines]
    w, h = int(max(widths)) + pad * 2, lh * len(lines) - 10 + pad * 2
    mask = Image.new("RGBA", (w, h), (0, 0, 0, 0)); md = ImageDraw.Draw(mask)
    im2 = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d2 = ImageDraw.Draw(im2)
    for k, l in enumerate(lines):
        x, y = pad + (w - pad * 2 - widths[k]) / 2, pad + k * lh
        md.text((x, y), l.replace("*", ""), font=FONT, fill=(0, 0, 0, 255), stroke_width=6, stroke_fill=(0, 0, 0, 255))
        for part, col in runs(l):
            d2.text((x, y), part, font=FONT, fill=col); x += FONT.getlength(part)
    sh = mask.filter(ImageFilter.GaussianBlur(14))
    sh = Image.alpha_composite(sh, sh)
    return Image.alpha_composite(Image.alpha_composite(Image.new("RGBA", (w, h), (0, 0, 0, 0)), sh), im2)


CAP_CACHE = {}


def draw_captions(frame, caps, t, cy=1430):
    img = None
    for (t0, t1, text) in caps:
        if not (t0 <= t < t1):
            continue
        if text not in CAP_CACHE:
            CAP_CACHE[text] = caption_layer(text)
        lay = CAP_CACHE[text]
        k = min(1, (t - t0) / 0.16); out = min(1, (t1 - t) / 0.14)
        a = min(k * (2 - k), out)
        dy = int((1 - k * (2 - k)) * 18)
        if img is None:
            img = Image.fromarray(frame).convert("RGBA")
        l2 = lay.copy(); l2.putalpha(l2.getchannel("A").point(lambda v: int(v * a)))
        cx = min(OW // 2, SAFE_RIGHT - (lay.width - 80) // 2)  # the words end left of the right-hand UI zone
        img.alpha_composite(l2, (cx - lay.width // 2, cy - lay.height // 2 + dy))
    return frame if img is None else np.asarray(img.convert("RGB"))


def grade(fr):
    # a gentle vignette; screen content stays true
    return (fr.astype(np.float32) * VIG).clip(0, 255).astype(np.uint8)


yy, xx = np.mgrid[0:OH, 0:OW]
VIG = (1 - 0.22 * (((xx - OW / 2) / (OW / 2)) ** 2 + ((yy - OH * 0.48) / (OH / 2)) ** 2) ** 1.6).clip(0.7, 1)[:, :, None].astype(np.float32)

TITLE = None


def title_over(fr, t):
    """The wordmark and the end line over a darkened frame (the end card when the 3D ending isn't there)."""
    global TITLE
    if TITLE is None:
        from bookend_title import title_layer
        TITLE = title_layer()
    k = min(1, max(0, (t - 0.3) / 0.6)); k = k * k * (3 - 2 * k)
    if k > 0.02:
        fr = cv2.GaussianBlur(fr, (0, 0), 1 + 22 * k)
    f = fr.astype(np.float32) * (1 - 0.6 * k) * (1 - 0.35 * k * GRAD)
    im = Image.fromarray(f.clip(0, 255).astype(np.uint8)).convert("RGBA")
    lay = TITLE.copy(); lay.putalpha(lay.getchannel("A").point(lambda v: int(v * k)))
    im.alpha_composite(lay)
    return np.asarray(im.convert("RGB"))


GRAD = np.clip(1 - np.arange(OH) / (OH * 0.45), 0, 1)[:, None, None].astype(np.float32)
CLEANERS = {}


def cleaner(name):
    if name not in CLEANERS:
        if name == "rec3":
            CLEANERS[name] = clean.Rec3Cleaner(WORK)
        elif name == "mur":
            CLEANERS[name] = clean.MurmurationCleaner(WORK, WORK + "/plates/r1_mur_median.png")
        elif name == "party2":
            CLEANERS[name] = clean.PartyCleaner(WORK)
    return CLEANERS[name]


def render_shot(s):
    path = f"{OUT}/{s['id']}.mp4"
    if os.path.exists(path) and (not ONLY or s["id"] not in ONLY):
        return
    n = int(round(s["dur"] * FPS))
    ts = [srcmap(s["map"], i / FPS) for i in range(n)]
    rd = Reader(s["src"], min(ts) - 0.05, max(ts) + 0.05)
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{OW}x{OH}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "fast", "-crf", "13", "-pix_fmt", "yuv420p", path + ".part.mp4"], stdin=subprocess.PIPE)
    for i in range(n):
        t = i / FPS
        fr = rd.at(ts[i])
        if s.get("clean"):
            fr = cleaner(s["clean"])(fr)
        if "stack" in s:
            top, bot = s["stack"]; gap = 12; hh = (OH - gap) // 2
            a = camera(fr, *interp(top, t), ow=OW, oh=hh); b = camera(fr, *interp(bot, t), ow=OW, oh=OH - gap - hh)
            out = np.concatenate([a, np.full((gap, OW, 3), 8, np.uint8), b])
        else:
            cx, cy, h = interp(s["cam"], t)[:3]
            out = camera(fr, cx, cy, h)
        out = grade(out)
        if s.get("title"):
            out = title_over(out, t)
        out = draw_captions(out, s.get("caps", []), t, s.get("cap_y", 1430))
        enc.stdin.write(np.ascontiguousarray(out).tobytes())
    enc.stdin.close(); enc.wait(); rd.close()
    os.replace(path + ".part.mp4", path)
    print("shot", s["id"], flush=True)


if __name__ == "__main__":
    for s in OPENING + SHOTS:
        if ONLY and s["id"] not in ONLY:
            continue
        render_shot(s)
    json.dump([{k: v for k, v in s.items() if k in ("id", "src", "dur", "map", "caps")} for s in OPENING + SHOTS], open(WORK + "/out/shots.json", "w"), indent=1)
