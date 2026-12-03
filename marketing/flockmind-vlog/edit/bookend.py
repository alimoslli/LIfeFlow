"""Corner-pin the cleaned screen into the Blender bookends (chroma-green screen + per-frame corners), and title the end.
  python3 -I edit/bookend.py <work> <bookend dir>
Writes out/bookend_open.mp4 and out/bookend_end.mp4 when the frames exist; otherwise leaves the slot empty and says so."""
import glob
import json
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clean  # noqa: E402

WORK, BD = sys.argv[1], sys.argv[2]
SW, SH, OW, OH = 2940, 1912, 1080, 1920
OPEN_FRAMES = 75     # the last 2.5 s of the opening dive
SRC = {"needs": WORK + "/syn/needs/needs.mp4", "rec2": WORK + "/../vlog_src/rec2.mov"}


def frames_of(path, t0, n, fps):
    p = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t0), "-i", path, "-frames:v", str(n), "-vf", f"fps={fps}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True)
    a = np.frombuffer(p.stdout, np.uint8)
    return a.reshape(-1, SH, SW, 3)


def pin(bg, screen, quad):
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [SW, 0], [SW, SH], [0, SH]]), np.float32(quad))
    warped = cv2.warpPerspective(screen, M, (OW, OH), flags=cv2.INTER_AREA if np.ptp(np.float32(quad)[:, 0]) < SW / 2 else cv2.INTER_CUBIC)
    f = bg.astype(np.int16)
    a = np.clip((f[:, :, 1] - np.maximum(f[:, :, 0], f[:, :, 2]) - 40) / 120.0, 0, 1)[:, :, None]
    out = bg * (1 - a) + warped * a
    return out.astype(np.uint8)


from bookend_title import title_layer  # noqa: E402


def encode(frames, path):
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{OW}x{OH}", "-r", "30", "-i", "-",
                            "-c:v", "libx264", "-preset", "fast", "-crf", "13", "-pix_fmt", "yuv420p", path], stdin=subprocess.PIPE)
    for fr in frames:
        enc.stdin.write(np.ascontiguousarray(fr).tobytes())
    enc.stdin.close(); enc.wait()


def run(shot, total):
    g = sorted(glob.glob(f"{BD}/{shot}_green/f*.png"))
    c = os.path.isfile(f"{BD}/{shot}_corners.json")
    if len(g) < total:
        print(f"{shot}: {len(g)}/{total} frames so far; slot left empty"); return False
    corners = json.load(open(f"{BD}/{shot}_corners.json")) if c else None
    def quad(i):
        if corners is not None:
            q = corners[i] if isinstance(corners, list) else corners[f"{i:04d}"] if f"{i:04d}" in corners else corners[str(i)]
        else:
            q = json.load(open(f"{BD}/{shot}_corners/f{i:04d}.json"))
        return q
    out = []
    if shot == "open":
        idx = list(range(total - OPEN_FRAMES, total))
        scr = frames_of(SRC["needs"], 0.0, 26, 30)
        for k, i in enumerate(idx):
            s = scr[min(len(scr) - 1, int(k / (len(idx) - 1) * (len(scr) - 1)))]
            out.append(pin(np.asarray(Image.open(g[i]).convert("RGB")), s, quad(i)))
        encode(out, WORK + "/out/bookend_open.mp4")
    else:
        cl = clean.PartyCleaner(WORK)
        s = cl(frames_of(SRC["rec2"], 62.2, 1, 30)[0])
        tl = title_layer()
        for i in range(total):
            fr = Image.fromarray(pin(np.asarray(Image.open(g[i]).convert("RGB")), s, quad(i))).convert("RGBA")
            a = min(1, max(0, (i - 30) / 24)); lay = tl.copy(); lay.putalpha(lay.getchannel("A").point(lambda v: int(v * a)))
            fr.alpha_composite(lay); out.append(np.asarray(fr.convert("RGB")))
        encode(out, WORK + "/out/bookend_end.mp4")
    print(shot, "ok"); return True


run("open", 120)
run("end", 120)
