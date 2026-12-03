"""Behind-the-scenes stills for a "how it was made" video. Only cleaned or synthetic pictures are used: Ali's real
pre-replacement screen is NEVER shown; a placeholder card stands in for it.
  python3 -I edit/makingof.py <work> <outdir>"""
import json
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shots import SHOTS  # noqa: E402

WORK, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
F = lambda s, w="SemiBold": ImageFont.truetype(f"/usr/share/fonts/opentype/inter/Inter-{w}.otf", s)  # noqa: E731
BG, INK, DIM = (13, 15, 22), (236, 239, 246), (140, 148, 168)
COL = {"needs": (229, 72, 61), "morning": (94, 158, 82), "codexclip": (80, 140, 230), "eggs": (242, 182, 48), "rec1": (160, 120, 220), "rec2": (60, 190, 200), "rec3": (230, 120, 170)}
TL = json.load(open(WORK + "/out/timeline.json"))


def grab(path, t, size=None):
    p = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True)
    import io
    im = Image.open(io.BytesIO(p.stdout)).convert("RGB")
    return im.resize(size) if size else im


# 1. storyboard grid with timings
cols, tw, th = 6, 270, 480
rows = (len(SHOTS) + cols - 1) // cols
sb = Image.new("RGB", (cols * (tw + 24) + 24, rows * (th + 120) + 140), BG); d = ImageDraw.Draw(sb)
d.text((24, 30), "Flockmind vlog: shot list", font=F(44, "Bold"), fill=INK)
for i, s in enumerate(SHOTS):
    x, y = 24 + (i % cols) * (tw + 24), 110 + (i // cols) * (th + 120)
    sb.paste(grab(f"{WORK}/out/shots/{s['id']}.mp4", s["dur"] * 0.5, (tw, th)), (x, y))
    t0 = TL["starts"][s["id"]]
    d.rectangle([x, y + th + 6, x + tw, y + th + 12], fill=COL[s["src"]])
    d.text((x, y + th + 20), f"{t0:05.2f}s  {s['id'][4:]}", font=F(20), fill=INK)
    cap = (s.get("caps") or [[0, 0, ""]])[0][2]
    d.text((x, y + th + 50), cap[:34], font=F(17, "Regular"), fill=DIM)
sb.save(OUT + "/01_storyboard.png")

# 2. timeline: coloured blocks per source, captions, beats
total = TL["total"]; Wd, sc = 2400, 2400 / total
tl = Image.new("RGB", (Wd + 80, 520), BG); d = ImageDraw.Draw(tl)
d.text((40, 24), "Cut list: one colour per source, captions above, 120 BPM beats below", font=F(30, "Bold"), fill=INK)
for k, v in TL["starts"].items():
    s = next((s for s in SHOTS if s["id"] == k), None); x0 = 40 + v * sc
    dur = s["dur"] if s else (2.5 if "open" in k else 4.0)
    c = COL[s["src"]] if s else (120, 120, 130)
    d.rounded_rectangle([x0 + 1, 230, x0 + dur * sc - 1, 330], 6, fill=c)
    d.text((x0 + 6, 300), (s["id"][:3] if s else k.split("_")[1][:4]), font=F(16), fill=(10, 10, 14))
    if s and s.get("caps"):
        d.text((x0 + 4, 150 + (hash(k) % 3) * 24), s["caps"][0][2][:22], font=F(15, "Regular"), fill=DIM)
for b in range(int(total * 2) + 1):
    x = 40 + b * 0.5 * sc; d.line([x, 345, x, 360 if b % 4 else 375], fill=(90, 96, 120), width=2)
for k, c in COL.items():
    i = list(COL).index(k); d.rectangle([40 + i * 230, 430, 64 + i * 230, 454], fill=c); d.text((72 + i * 230, 430), k, font=F(20), fill=INK)
tl.save(OUT + "/04_timeline.png")

# 3. replacement demos (after cleaning only; the "before" is a placeholder card)
plate = Image.open(WORK + "/plates/claude_base.png").convert("RGB")
full = Image.open(WORK + "/syn/r3plate/stills/t0.00.png").convert("RGB")
frames = []
for k, a in enumerate((0.0, 0.33, 0.66, 1.0)):
    im = plate.copy(); m = Image.new("L", im.size, 0); md = ImageDraw.Draw(m)
    md.rectangle([645, 156 + int((1 - a) * 1586), 2940, 1742], fill=255)
    im.paste(full, (0, 0), m)
    dd = ImageDraw.Draw(im); dd.rectangle([645, 156, 2938, 1742], outline=(80, 220, 140), width=8); dd.rectangle([12, 612, 636, 1262], outline=(80, 220, 140), width=8)
    frames.append(im.resize((735, 478)))
card = Image.new("RGB", (735, 478), (40, 44, 56)); cd = ImageDraw.Draw(card)
cd.rounded_rectangle([40, 40, 695, 438], 24, outline=(120, 128, 150), width=3); cd.text((367, 239), "his real screen (private)", font=F(34), fill=(200, 205, 220), anchor="mm")
demo = Image.new("RGB", (735 * 5 + 60, 478 + 120), BG); d = ImageDraw.Draw(demo)
d.text((20, 20), "Window regions outlined; the made-up project slides in", font=F(34, "Bold"), fill=INK)
for i, im in enumerate([card] + frames):
    demo.paste(im, (10 + i * 745, 100))
demo.save(OUT + "/02a_replacement_window.png")

# bird mask: the Flockmind pixels kept from rec3 (on black), then composited onto the made-up app
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clean  # noqa: E402
c = clean.Rec3Cleaner(WORK)
p = subprocess.run(["ffmpeg", "-v", "error", "-ss", "1.6", "-i", WORK + "/../vlog_src/rec3.mov", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True)
fr = np.frombuffer(p.stdout, np.uint8).reshape(1912, 2940, 3)
cleaned = c(fr)
diff = np.abs(cleaned.astype(int) - c.plate.astype(int)).sum(2) > 30
birds = np.where(diff[:, :, None], cleaned, 0).astype(np.uint8)
crop = (1900, 300, 2940, 1100)
a = Image.fromarray(birds).crop(crop); b = Image.fromarray(cleaned).crop(crop)
m2 = Image.new("RGB", (a.width * 2 + 60, a.height + 120), BG); d = ImageDraw.Draw(m2)
d.text((20, 20), "Flockmind's own pixels kept from the recording (left), composited on the made-up app (right)", font=F(30, "Bold"), fill=INK)
m2.paste(a, (20, 100)); m2.paste(b, (a.width + 40, 100)); m2.save(OUT + "/02b_bird_mask.png")

# 5. the virtual camera over the cleaned full screen
for k, s in enumerate([x for x in SHOTS if x["src"] in ("morning", "needs", "eggs") and "cam" in x][:4]):
    src = f"{WORK}/syn/{s['src']}/{s['src']}.mp4"
    tm = s["map"][0][1]; im = grab(src, tm).resize((1470, 956)); dd = ImageDraw.Draw(im)
    cx, cy, h = s["cam"][0][1:4]; w = h * 9 / 16
    dd.rectangle([(cx - w / 2) / 2, (cy - h / 2) / 2, (cx + w / 2) / 2, (cy + h / 2) / 2], outline=(255, 210, 60), width=5)
    dd.text((20, 20), f"{s['id']}: the 9:16 camera over the 2940x1912 screen", font=F(28, "Bold"), fill=(255, 210, 60))
    im.save(f"{OUT}/05_camera_{k + 1}.png")
print("making-of stills in", OUT)
