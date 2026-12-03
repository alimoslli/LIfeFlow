"""'Flockmind - how it was made': a 9:16 behind-the-scenes video built like a screen recording of the process.
Blender passes (wireframe, clay, lighting, depth, final), the green screen and its corner pin, the code, the render
log, the edit timeline and the OCR privacy check. Only synthetic or cleaned pictures are used: nothing from the real
recordings before replacement, no real chat or file names.

  python3 tools/howmade.py <bookend_dir> <work_dir> <vlog.mp4> <ocr_report.json> <out.mp4> [timeline.json]
"""
import io
import json
import math
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.signal import butter, sosfilt

BD, WORK, VLOG, OCR, OUTFILE = sys.argv[1:6]
MO = os.path.join(BD, "making-of")
W, H, FPS = 1080, 1920, 30
BG = (11, 12, 17)
PANEL, PANEL2, LINE = (24, 26, 33), (32, 34, 43), (52, 55, 68)
INK, DIM, ACC, GRN = (236, 239, 246), (140, 148, 168), (255, 170, 60), (70, 210, 120)


def inter(s, w="SemiBold"):
    return ImageFont.truetype(f"/usr/share/fonts/opentype/inter/Inter-{w}.otf", s)


MONO = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", s)  # noqa: E731
F_CAP, F_T, F_S, F_M = inter(48), inter(26, "Medium"), inter(22, "Medium"), MONO(22)


def ease(k):
    k = min(1, max(0, k))
    return k * k * (3 - 2 * k)


def load(p, size=None):
    im = Image.open(p).convert("RGB")
    return im.resize(size, Image.LANCZOS) if size else im


def grab(path, t):
    b = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", path, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True).stdout
    return Image.open(io.BytesIO(b)).convert("RGB")


def frames_of(path, w, h, fps=None, t0=0.0, n=None):
    if not os.path.exists(path):
        print("missing", path)
        return np.zeros((1, h, w, 3), np.uint8)
    cmd = ["ffmpeg", "-v", "error", "-ss", str(t0), "-i", path]
    if n:
        cmd += ["-frames:v", str(n)]
    vf = ([f"fps={fps}"] if fps else []) + [f"scale={w}:{h}:flags=area"]
    cmd += ["-vf", ",".join(vf), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    a = np.frombuffer(subprocess.run(cmd, capture_output=True).stdout, np.uint8)
    return a.reshape(-1, h, w, 3)


def dur(p):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True).stdout)


# ---------------------------------------------------------------- the 'app window' every segment sits in
WIN = (24, 150, 1056, 1590)
VP = (40, 262, 40 + 742, 262 + 1320)  # a 9:16 viewport, 742x1320
SIDE = (VP[2] + 14, VP[1], WIN[2] - 16, VP[3])
OUTLINER = ["camera", "desk", "desk_mat", "laptop_base", "keys", "key_backlight", "lid", "display", "screen_light", "lamp_spot", "lamp_shade",
            "mug", "steam", "plant", "books", "notebook", "window", "city_lights", "street_lights"]


def window(title, tabs=None, active=None, side=None, hl=None):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle(WIN, 18, fill=PANEL, outline=LINE, width=2)
    d.rounded_rectangle((WIN[0], WIN[1], WIN[2], WIN[1] + 56), 18, fill=PANEL2)
    d.rectangle((WIN[0], WIN[1] + 30, WIN[2], WIN[1] + 56), fill=PANEL2)
    for i, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        d.ellipse((WIN[0] + 22 + i * 28, WIN[1] + 20, WIN[0] + 38 + i * 28, WIN[1] + 36), fill=c)
    d.text(((WIN[0] + WIN[2]) // 2, WIN[1] + 28), title, font=F_T, fill=DIM, anchor="mm")
    if tabs:
        x = VP[0]
        for t in tabs:
            w = d.textlength(t, font=F_S) + 34
            on = t == active
            d.rounded_rectangle((x, WIN[1] + 66, x + w, WIN[1] + 102), 9, fill=(70, 74, 92) if on else PANEL2)
            d.text((x + w / 2, WIN[1] + 84), t, font=F_S, fill=INK if on else DIM, anchor="mm")
            TAB_POS[t] = (x + w / 2, WIN[1] + 84)
            x += w + 8
    if side == "outliner":
        d.rounded_rectangle(SIDE, 10, fill=(19, 20, 26))
        d.text((SIDE[0] + 14, SIDE[1] + 14), "scene", font=F_S, fill=DIM)
        for i, n in enumerate(OUTLINER):
            y = SIDE[1] + 56 + i * 40
            if n == hl:
                d.rounded_rectangle((SIDE[0] + 6, y - 6, SIDE[2] - 6, y + 30), 6, fill=(60, 90, 150))
            d.rectangle((SIDE[0] + 16, y + 6, SIDE[0] + 28, y + 18), fill=(250, 160, 60) if n in ("camera", "screen_light", "lamp_spot") else (120, 170, 255))
            d.text((SIDE[0] + 40, y), n, font=MONO(20), fill=INK if n == hl else DIM)
            OUT_POS[n] = (SIDE[0] + 90, y + 12)
    return im, d


TAB_POS, OUT_POS = {}, {}


def caption(im, text, k=1.0):
    if not text or k <= 0:
        return
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    y = 1716 + int(16 * (1 - ease(k)))
    d.text((W // 2 + 2, y + 3), text, font=F_CAP, fill=(0, 0, 0, int(160 * k)), anchor="mm")
    d.text((W // 2, y), text, font=F_CAP, fill=(*INK, int(255 * min(1, k))), anchor="mm")
    im.paste(lay, (0, 0), lay)


def cursor(im, pos, click=0.0):
    d = ImageDraw.Draw(im)
    x, y = pos
    if click > 0:
        r = 10 + 34 * click
        d.ellipse((x - r, y - r, x + r, y + r), outline=(255, 255, 255), width=3)
    pts = [(x, y), (x, y + 34), (x + 9, y + 26), (x + 16, y + 41), (x + 22, y + 38), (x + 15, y + 24), (x + 26, y + 24)]
    d.polygon([(px + 2, py + 2) for px, py in pts], fill=(0, 0, 0))
    d.polygon(pts, fill=(255, 255, 255), outline=(20, 20, 20))


def vp_paste(im, pic):
    im.paste(pic.resize((VP[2] - VP[0], VP[3] - VP[1]), Image.LANCZOS) if pic.size != (VP[2] - VP[0], VP[3] - VP[1]) else pic, VP[:2])


def to_vp(x, y):
    return VP[0] + x * (VP[2] - VP[0]) / 1080, VP[1] + y * (VP[3] - VP[1]) / 1920


def pin(bg, screen, quad):
    sh, sw = screen.shape[:2]
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [sw, 0], [sw, sh], [0, sh]]), np.float32(quad))
    warped = cv2.warpPerspective(screen, M, (bg.shape[1], bg.shape[0]), flags=cv2.INTER_AREA)
    f = bg.astype(np.int16)
    a = np.clip((f[:, :, 1] - np.maximum(f[:, :, 0], f[:, :, 2]) - 40) / 120.0, 0, 1)[:, :, None]
    return (bg * (1 - a) + warped * a).astype(np.uint8)


# ---------------------------------------------------------------- assets
print("loading assets", flush=True)
VPS = (VP[2] - VP[0], VP[3] - VP[1])
TT = [load(f"{MO}/turntable/t{i:04d}.png", VPS) for i in range(0, 120)]
code = [load(f"{MO}/code_{i:02d}.png") for i in (1, 2, 3)]
CODE = Image.new("RGB", (1080, sum(c.height for c in code) + 60), (24, 25, 22))
y = 0
for c in code:
    CODE.paste(c, (0, y))
    y += c.height + 30
CODE = CODE.crop((0, 0, 770, CODE.height)).resize((1000, int(CODE.height * 1000 / 770)), Image.LANCZOS)  # zoomed in: readable on a phone
CORN = json.load(open(f"{BD}/open_corners.json"))
NEEDS = frames_of(f"{WORK}/syn/needs/needs.mp4", 2940, 1912, n=26)  # the made-up project screen (synthetic)


def final_of(f):
    g = np.asarray(load(f"{BD}/open_green/f{f:04d}.png"))
    return Image.fromarray(pin(g, NEEDS[min(25, f % 26)], CORN[f]))


PASSES = {}
for f in (0, 60):
    PASSES[f] = {"wireframe": load(f"{MO}/breakdown_f{f:04d}_01_wireframe.png", VPS), "clay": load(f"{MO}/breakdown_f{f:04d}_02_clay.png", VPS),
                 "lighting": load(f"{MO}/breakdown_f{f:04d}_03_lighting.png", VPS), "depth": load(f"{MO}/breakdown_f{f:04d}_04_depth.png", VPS),
                 "final": final_of(f).resize(VPS, Image.LANCZOS)}
GREEN60 = load(f"{BD}/open_green/f0060.png")
TEST60 = load(f"{BD}/open_test/f0060.png")
FINAL60 = final_of(60)
OPEN_G = [load(f"{BD}/open_green/f{i:04d}.png", VPS) for i in range(0, 120, 1)]
BOOK_OPEN = frames_of(f"{WORK}/out/bookend_open.mp4", 1080, 1920)
BOOK_END = frames_of(f"{WORK}/out/bookend_end.mp4", 1080, 1920)
LOG = [l.split() for l in open(f"{MO}/render_log.txt") if " FRAME " in l]
LOG = [(p[0], p[2], int(p[3]), p[4]) for p in LOG if len(p) >= 5]
seen, order = set(), []
for ts, shot, f, s in LOG:  # render order, each frame once (a restart repeats nothing)
    if (shot, f) not in seen:
        seen.add((shot, f))
        order.append((ts, shot, f, s))
TL_ = json.load(open(sys.argv[6] if len(sys.argv) > 6 else f"{WORK}/out/timeline_noop.json"))  # the cut of <vlog.mp4> (no opening)
VDUR = dur(VLOG)
N_EDIT = 195
EDITF = frames_of(VLOG, 540, 960, fps=N_EDIT / VDUR)[:N_EDIT]
N_EDIT = len(EDITF)
R = json.load(open(OCR))
PICK = [R["per_frame"][round(i * (len(R["per_frame"]) - 1) / 11)] for i in range(12)]
OCRF = [grab(VLOG, p["t"]).resize((216, 384), Image.LANCZOS) for p in PICK]
N_CLEAN = sum(1 for p in R["per_frame"] if not p["found"])
print("assets ready", flush=True)

CLICKS, WHOOSH = [], []  # times for the sound


# ---------------------------------------------------------------- segments: (duration, draw(t) -> image)
def seg_turntable(t):
    im, d = window("bookends.blend  ·  viewport  ·  clay", side="outliner")
    vp_paste(im, TT[min(119, int(t * FPS))])
    caption(im, "how the 3d opening was made" if t < 2.0 else "a desk at night, all built in python", ease((t % 2.0) / 0.3))
    return im


def seg_code(t):
    im, d = window("blender/bookends.py  ·  env.py")
    box = (WIN[0] + 16, WIN[1] + 70, WIN[2] - 16, WIN[3] - 16)
    vis = box[3] - box[1]
    span = CODE.height - vis
    y = int(span * ease(t / 6.5) * 0.98)
    im.paste(CODE.crop((0, y, 1000, y + vis)), box[:2])
    caption(im, "every prop, light and camera move is code", ease(t / 0.3))
    return im


TABS = ["wireframe", "clay", "lighting", "depth", "final"]
TAB_CAP = {"wireframe": "wireframe", "clay": "clay", "lighting": "lighting only", "depth": "depth", "final": "final frame"}


def seg_passes(t):
    step = 2.6
    i = min(4, int(t / step))
    tl = t - i * step
    cur, prev = TABS[i], TABS[max(0, i - 1)]
    im, d = window("bookends.blend  ·  frame 0  ·  render passes", TABS, cur, side="outliner")
    pic = PASSES[0][cur]
    if i > 0 and tl < 0.45:  # a wipe from the previous pass
        k = ease(tl / 0.45)
        base = PASSES[0][prev].copy()
        x = int(VPS[0] * k)
        base.paste(pic.crop((0, 0, x, VPS[1])), (0, 0))
        pic = base
        ImageDraw.Draw(pic).line((x, 0, x, VPS[1]), fill=(255, 255, 255), width=3)
    vp_paste(im, pic)
    # the cursor travels to the next tab and clicks it just before the switch
    nxt = TABS[min(4, i + 1)]
    a, b = TAB_POS[cur], TAB_POS[nxt]
    k = ease((tl - 1.6) / 0.8) if i < 4 else 0
    pos = (a[0] + (b[0] - a[0]) * k + 6, a[1] + (b[1] - a[1]) * k + 4)
    click = max(0.0, 1 - abs(tl - 0.05) / 0.25) if i > 0 else 0
    cursor(im, pos if i < 4 or tl > 0 else a, click)
    caption(im, TAB_CAP[cur], ease(tl / 0.3))
    return im


def seg_flip(t):
    i = min(4, int(t / 0.5))
    im, d = window("bookends.blend  ·  frame 60  ·  render passes", TABS, TABS[i], side="outliner")
    vp_paste(im, PASSES[60][TABS[i]])
    caption(im, "every frame gets the same passes", ease(t / 0.3))
    return im


def seg_green(t):
    im, d = window("bookends.blend  ·  frame 60  ·  screen", side="outliner", hl="display" if t > 0.6 else None)
    q = [to_vp(*p) for p in CORN[60]]
    if t < 4.5:
        pic = GREEN60
    elif t < 6.0:
        k = ease((t - 4.5) / 0.6)
        pic = GREEN60.copy()
        m = Image.new("L", pic.size, 0)
        ImageDraw.Draw(m).rectangle((0, 0, int(1080 * k), 1920), fill=255)
        pic.paste(TEST60, (0, 0), m)
    else:
        k = ease((t - 6.0) / 0.6)
        pic = TEST60.copy()
        m = Image.new("L", pic.size, 0)
        ImageDraw.Draw(m).rectangle((0, 0, int(1080 * k), 1920), fill=255)
        pic.paste(FINAL60, (0, 0), m)
    vp_paste(im, pic.resize(VPS, Image.LANCZOS))
    d = ImageDraw.Draw(im)
    if 1.0 < t < 6.0:
        k = ease((t - 1.0) / 1.2)
        lab = ["TL", "TR", "BR", "BL"]
        for j in range(4):
            kj = ease((t - 1.0 - j * 0.25) / 0.3)
            if kj <= 0:
                continue
            x, y = q[j]
            r = 9
            d.ellipse((x - r, y - r, x + r, y + r), outline=ACC, width=3)
            d.text((x + (-22 if j in (0, 3) else 22), y + (-24 if j < 2 else 24)), lab[j], font=F_S, fill=ACC, anchor="mm")
            x2, y2 = q[(j + 1) % 4]
            d.line((x, y, x + (x2 - x) * kj, y + (y2 - y) * kj), fill=ACC, width=2)
    if 2.6 < t < 6.2:
        k = ease((t - 2.6) / 0.4)
        bx, by = 120, 1330
        d.rounded_rectangle((bx, by, bx + 840, by + 146), 12, fill=(16, 17, 22), outline=LINE, width=2)
        d.text((bx + 20, by + 16), "open_corners.json  ·  frame 60", font=F_S, fill=DIM)
        c = CORN[60]
        s = "[" + ", ".join(f"[{x:.1f}, {y:.1f}]" for x, y in c[:2]) + ",\n " + ", ".join(f"[{x:.1f}, {y:.1f}]" for x, y in c[2:]) + "]"
        d.multiline_text((bx + 20, by + 50), s[: int(len(s) * k)], font=MONO(20), fill=GRN, spacing=6)
        d.text((bx + 20, by + 114), "top-left, top-right, bottom-right, bottom-left (px)", font=MONO(17), fill=DIM)
    pos = OUT_POS["display"] if t < 1.6 else (VP[0] + 520, VP[1] + 900)
    cursor(im, (pos[0] + 4, pos[1] + 2), max(0.0, 1 - abs(t - 0.6) / 0.25))
    cap = "the screen renders pure green" if t < 1.0 else "plus its 4 corners, every frame" if t < 4.5 else "a test card proves they line up" if t < 6.0 else "then the made-up project pins in"
    caption(im, cap, ease((t - (0 if t < 1.0 else 1.0 if t < 4.5 else 4.5 if t < 6.0 else 6.0)) / 0.3))
    return im


def seg_dive(t):
    if t < 4.0:
        i = min(119, int(t * FPS))
        im, d = window(f"bookends.blend  ·  opening  ·  frame {i}", side="outliner", hl="camera")
        pic = OPEN_G[i].copy()
        dv = ImageDraw.Draw(pic)
        q = [(x * VPS[0] / 1080, y * VPS[1] / 1920) for x, y in CORN[i]]  # drawn on the viewport so it clips there
        dv.line(q + [q[0]], fill=ACC, width=2)
        for x, y in q:
            dv.ellipse((x - 7, y - 7, x + 7, y + 7), outline=ACC, width=3)
        vp_paste(im, pic)
        caption(im, "the corners ride the camera dive", ease(t / 0.3))
    else:
        i = min(len(BOOK_OPEN) - 1, int((t - 4.0) * FPS))
        im = Image.fromarray(BOOK_OPEN[i])
        caption(im, "into the screen recording", ease((t - 4.0) / 0.3))
    return im


def seg_render(t):
    im, d = window("render_all.sh  ·  EEVEE  ·  1080x1920  ·  24 samples")
    n = len(order)
    k = min(n - 1, int(n * t / 6.0))
    ts, shot, f, secs = order[k]
    pic = load(f"{BD}/{shot}_green/f{f:04d}.png", (int(VPS[0] * 0.86), int(VPS[1] * 0.86)))
    px = (W - pic.width) // 2
    im.paste(pic, (px, WIN[1] + 72))
    term = (WIN[0] + 16, WIN[1] + 72 + pic.height + 14, WIN[2] - 16, WIN[3] - 16)
    d.rounded_rectangle(term, 10, fill=(8, 9, 12))
    lines = order[max(0, k - 4):k + 1]
    for j, (a, s_, ff, sc) in enumerate(lines):
        d.text((term[0] + 16, term[1] + 14 + j * 30), f"{a}  FRAME {s_:<4} {ff:>3}  {sc}", font=MONO(21), fill=GRN if j == len(lines) - 1 else DIM)
    done = k + 1
    d.rectangle((term[0] + 16, term[3] - 26, term[2] - 16, term[3] - 16), fill=(30, 32, 40))
    d.rectangle((term[0] + 16, term[3] - 26, term[0] + 16 + (term[2] - term[0] - 32) * done / 240, term[3] - 16), fill=GRN)
    caption(im, "240 frames, about a minute each", ease(t / 0.3))
    return im


def seg_edit(t):
    im, d = window("edit  ·  timeline  ·  120 bpm")
    i = min(N_EDIT - 1, int(N_EDIT * t / 6.5))
    prev = Image.fromarray(EDITF[i])
    im.paste(prev, ((W - 540) // 2, WIN[1] + 80))
    total = TL_["total"]
    tl = (WIN[0] + 20, WIN[1] + 80 + 960 + 40, WIN[2] - 20, WIN[3] - 30)
    d.rounded_rectangle(tl, 10, fill=(16, 17, 22))
    x0, x1 = tl[0] + 14, tl[2] - 14
    sc = (x1 - x0) / total
    starts = sorted(TL_["starts"].items(), key=lambda kv: kv[1])
    for j, (name, st) in enumerate(starts):
        en = starts[j + 1][1] if j + 1 < len(starts) else total
        c = (90, 140, 230) if "bookend" in name else [(229, 72, 61), (94, 158, 82), (242, 182, 48), (60, 190, 200), (230, 120, 170), (160, 120, 220)][j % 6]
        d.rounded_rectangle((x0 + st * sc + 1, tl[1] + 20, x0 + en * sc - 1, tl[1] + 110), 5, fill=c)
        lab = "3d" if "bookend" in name else name[:3]
        if (en - st) * sc > 30:
            d.text((x0 + st * sc + 5, tl[1] + 86), lab, font=MONO(16), fill=(10, 10, 14))
    # audio lane and beat grid
    for b in range(int(total * 2) + 1):
        x = x0 + b * 0.5 * sc
        d.line((x, tl[1] + 128, x, tl[1] + (150 if b % 4 else 168)), fill=(90, 96, 120), width=2)
    rng = np.random.default_rng(3)
    amp = np.abs(np.convolve(rng.standard_normal(400), np.ones(6) / 6, "same"))
    for j in range(400):
        x = x0 + j * (x1 - x0) / 400
        a = 6 + 26 * amp[j]
        d.line((x, tl[1] + 210 - a, x, tl[1] + 210 + a), fill=(70, 120, 90), width=2)
    ph = x0 + (x1 - x0) * i / (N_EDIT - 1)
    d.line((ph, tl[1] + 6, ph, tl[3] - 6), fill=(255, 80, 80), width=3)
    d.polygon([(ph - 9, tl[1] + 4), (ph + 9, tl[1] + 4), (ph, tl[1] + 16)], fill=(255, 80, 80))
    caption(im, "then the cut, on a 120 bpm grid", ease(t / 0.3))
    return im


def seg_ocr(t):
    im, d = window("ocr_check.py  ·  final video")
    cols, tw, th = 4, 216, 384
    gx = (W - (cols * tw + (cols - 1) * 20)) // 2
    for j, fr in enumerate(OCRF):
        x, y = gx + (j % cols) * (tw + 20), WIN[1] + 90 + (j // cols) * (th + 24)
        im.paste(fr, (x, y))
        tj = 0.25 + j * 0.25
        if t > tj:
            k = ease((t - tj) / 0.25)
            ok = not PICK[j]["found"]
            c = GRN if ok else ACC
            r = int(18 * k)
            d.ellipse((x + tw - 30 - r, y + 30 - r, x + tw - 30 + r, y + 30 + r), fill=c)
            if k > 0.8 and ok:
                d.line([(x + tw - 39, y + 30), (x + tw - 32, y + 38), (x + tw - 20, y + 22)], fill=(255, 255, 255), width=4)
        elif t > tj - 0.25:
            yy = y + int(th * (t - tj + 0.25) / 0.25)
            d.line((x, yy, x + tw, yy), fill=(120, 200, 255), width=3)
    if t > 3.4:
        k = ease((t - 3.4) / 0.4)
        msg = f"{R['frames']} frames read  ·  {N_CLEAN} clean  ·  {R['frames'] - N_CLEAN} checked by eye"
        d.text((W // 2, WIN[3] - 60), msg, font=F_S, fill=(*GRN,) if k > 0.5 else DIM, anchor="mm")
    caption(im, "an ocr pass reads every frame" if t < 3.0 else "nothing real left on screen", ease((t if t < 3.0 else t - 3.0) / 0.3))
    return im


def seg_end(t):
    i = min(len(BOOK_END) - 1, int(t * FPS))
    im = Image.fromarray(BOOK_END[i])
    return im


SEGS = [(4.0, seg_turntable, "turntable"), (6.5, seg_code, "code"), (13.0, seg_passes, "passes"), (2.5, seg_flip, "flip"), (8.0, seg_green, "green"),
        (6.5, seg_dive, "dive"), (6.0, seg_render, "render"), (6.5, seg_edit, "edit"), (5.0, seg_ocr, "ocr"), (4.0, seg_end, "end")]
TOTAL = sum(s[0] for s in SEGS)
XF = 6  # crossfade frames between segments


def frame_at(T):
    t0 = 0.0
    for j, (dd, fn, _) in enumerate(SEGS):
        if T < t0 + dd or j == len(SEGS) - 1:
            im = fn(T - t0)
            if j > 0 and T - t0 < XF / FPS:  # crossfade from the end of the previous segment
                pd, pfn, _ = SEGS[j - 1]
                k = (T - t0) / (XF / FPS)
                im = Image.blend(pfn(pd - 1e-3), im, ease(k))
            if T > TOTAL - 0.8:
                im = Image.blend(im, Image.new("RGB", (W, H), (0, 0, 0)), ease((T - (TOTAL - 0.8)) / 0.8))
            return im
        t0 += dd


# sound events from the timeline
t0 = 0.0
for dd, fn, name in SEGS:
    if t0 > 0:
        WHOOSH.append(t0 - 0.12)
    if name == "passes":
        CLICKS += [t0 + i * 2.6 + 0.05 for i in range(1, 5)]
    if name == "green":
        CLICKS += [t0 + 0.6]
    if name == "flip":
        CLICKS += [t0 + i * 0.5 for i in range(1, 5)]
    t0 += dd

# ---------------------------------------------------------------- video
if os.environ.get("PREVIEW"):  # PREVIEW=t1,t2,... writes stills instead of the video
    for T in os.environ["PREVIEW"].split(","):
        frame_at(float(T)).save(f"{OUTFILE}_{float(T):05.1f}.png")
    sys.exit(0)
tmpv = OUTFILE + ".video.mp4"
enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", tmpv], stdin=subprocess.PIPE)
NF = int(round(TOTAL * FPS))
for n in range(NF):
    enc.stdin.write(np.asarray(frame_at(n / FPS)).tobytes())
    if n % 150 == 0:
        print("frame", n, "/", NF, flush=True)
enc.stdin.close()
enc.wait()

# ---------------------------------------------------------------- music: a calm 100 BPM bed made in code, with clicks and whooshes
SR = 48000
N = int((TOTAL + 1) * SR)
rng = np.random.default_rng(5)
BEAT = 60 / 100


def lp(x, f):
    return sosfilt(butter(2, f, "low", fs=SR, output="sos"), x)


def hp(x, f):
    return sosfilt(butter(2, f, "high", fs=SR, output="sos"), x)


def mtof(m):
    return 440 * 2 ** ((m - 69) / 12)


def add(buf, x, t, g=1.0):
    i = int(t * SR)
    if i >= len(buf):
        return
    n = min(len(x), len(buf) - i)
    buf[i:i + n] += x[:n] * g


tt = lambda d: np.arange(int(d * SR)) / SR  # noqa: E731
L = np.zeros(N)
Rr = np.zeros(N)
chords = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 66]]  # Am7 Fmaj7 Cmaj7 G
bar = 4 * BEAT
nb = int(TOTAL / bar) + 2
for b in range(nb):
    ch = chords[b % 4]
    tb = b * bar
    x = tt(bar + 1.0)
    pad = sum(np.sin(2 * np.pi * mtof(m) * x * (1 + 0.002 * s)) for m in ch for s in (-1, 1)) / 8
    e = np.minimum(1, x / 0.6) * np.exp(-np.maximum(0, x - bar) / 0.4)
    pad = lp(pad * e, 1800)
    add(L, pad, tb, 0.22)
    add(Rr, pad, tb + 0.01, 0.22)
    bs = np.sin(2 * np.pi * mtof(ch[0] - 24) * x[: int(bar * SR)]) * np.exp(-x[: int(bar * SR)] / 1.2)
    add(L, bs, tb, 0.30)
    add(Rr, bs, tb, 0.30)
    if tb < 1.5 or tb > TOTAL - 4:
        continue
    for s in range(8):  # soft plucked arpeggio
        m = ch[[0, 2, 1, 3, 2, 1, 3, 2][s]] + 12
        xp = tt(0.5)
        p = np.sin(2 * np.pi * mtof(m) * xp) * np.exp(-xp / 0.18) + 0.3 * np.sin(4 * np.pi * mtof(m) * xp) * np.exp(-xp / 0.08)
        add(L if s % 2 else Rr, p, tb + s * BEAT / 2, 0.10)
    for s in range(4):  # kick on 1 and 3, a soft hat on the off-beats
        if s % 2 == 0:
            xk = tt(0.4)
            k = np.sin(2 * np.pi * np.cumsum(45 + 80 * np.exp(-xk * 30)) / SR) * np.exp(-xk * 9)
            add(L, k, tb + s * BEAT, 0.45)
            add(Rr, k, tb + s * BEAT, 0.45)
        xh = tt(0.08)
        h = hp(rng.standard_normal(len(xh)), 7000) * np.exp(-xh * 60)
        add(L, h, tb + s * BEAT + BEAT / 2, 0.05)
        add(Rr, h, tb + s * BEAT + BEAT / 2, 0.06)
for c in CLICKS:
    xc = tt(0.03)
    k = hp(rng.standard_normal(len(xc)), 2500) * np.exp(-xc * 300)
    add(L, k, c, 0.25)
    add(Rr, k, c, 0.25)
for w in WHOOSH:
    xw = tt(0.5)
    n_ = lp(hp(rng.standard_normal(len(xw)), 400), 3000) * np.sin(np.pi * xw / 0.5) ** 2
    add(L, n_, w, 0.06)
    add(Rr, n_, w, 0.06)
fade = np.ones(N)
fe = int((TOTAL - 1.5) * SR)
fade[fe:] = np.clip(1 - (np.arange(N - fe) / SR) / 1.5, 0, 1)
st = np.stack([L * fade, Rr * fade], 1)
st = st / (np.abs(st).max() + 1e-9) * 0.5
wav = OUTFILE + ".mix.wav"
import wave  # noqa: E402

with wave.open(wav, "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes((st * 32767).astype(np.int16).tobytes())
m = subprocess.run(["ffmpeg", "-hide_banner", "-i", wav, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
dj = json.loads(m[m.rindex("{"):m.rindex("}") + 1])
af = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={dj['input_i']}:measured_TP={dj['input_tp']}:measured_LRA={dj['input_lra']}"
      f":measured_thresh={dj['input_thresh']}:offset={dj['target_offset']}:linear=true")
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", tmpv, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", af, "-ar", "48000", "-c:a", "aac", "-b:a", "256k",
                "-movflags", "+faststart", "-shortest", OUTFILE], check=True)
os.remove(tmpv)
os.remove(wav)
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", OUTFILE, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
print("\n".join(l for l in r.splitlines()[-14:] if "I:" in l or "Peak:" in l))
print("total", round(TOTAL, 2), "->", OUTFILE)
