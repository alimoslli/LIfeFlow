"""Corner-pin the cleaned screen into the Blender bookends (chroma-green screen + per-frame corners), and title the end.
  python3 -I edit/bookend.py <work> <bookend dir>
Writes out/bookend_open.mp4 (the screen shows the vlog's first frame), out/bookend_open_gh.mp4 (the screen shows the
opening's first frame, the GitHub releases page, for the cut with the setup) and out/bookend_end.mp4 when the frames exist;
otherwise leaves the slot empty and says so."""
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
from shots import SHOTS  # noqa: E402

WORK, BD = sys.argv[1], sys.argv[2]
SW, SH, OW, OH = 2940, 1912, 1080, 1920
OPEN_FRAMES = 75     # the last 2.5 s of the opening dive
END_CROP = next(k for k in SHOTS if k["id"] == "s17_party")["cam"][-1][1:]  # (cx, cy, h) of the party's last frame
EASE_FRAMES = 27     # 0.9 s: the ending's screen eases from that crop to the whole screen
SRC = {"needs": WORK + "/syn/needs/needs.mp4", "opening": WORK + "/syn/opening/opening.mp4", "rec2": WORK + "/../vlog_src/rec2.mov"}


def frames_of(path, t0, n, fps):
    p = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t0), "-i", path, "-frames:v", str(n), "-vf", f"fps={fps}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True)
    a = np.frombuffer(p.stdout, np.uint8)
    return a.reshape(-1, SH, SW, 3)


RNG = np.random.default_rng(7)


def pin(bg, screen, quad):
    """The screen into the green: then the plate's own look on it, so it doesn't sit flat on the 3D. A touch of softness
    that grows as the camera pulls back (sharp when the screen fills the frame, ~0.6 px when it is small), the render's
    grain, and a faint glow of the screen onto the bezel around it."""
    q = np.float32(quad); width = float(np.ptp(q[:, 0]))
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [SW, 0], [SW, SH], [0, SH]]), q)
    warped = cv2.warpPerspective(screen, M, (OW, OH), flags=cv2.INTER_AREA if width < SW / 2 else cv2.INTER_CUBIC).astype(np.float32)
    f = bg.astype(np.int16)
    a = np.clip((f[:, :, 1] - np.maximum(f[:, :, 0], f[:, :, 2]) - 40) / 120.0, 0, 1)[:, :, None]
    soft = 0.6 * min(1.0, max(0.0, (2000.0 - width) / 1300.0))
    if soft > 0.05:
        warped = cv2.GaussianBlur(warped, (0, 0), soft)
    # the render's grain, measured on the plate's flat areas around the screen (the bright green is far noisier than
    # the dark room, so it isn't used), a little lower for the dark screen
    gr = cv2.cvtColor(bg, cv2.COLOR_RGB2GRAY).astype(np.float32)
    flat = (a[:, :, 0] < 0.01) & (np.abs(cv2.Laplacian(cv2.GaussianBlur(gr, (0, 0), 3), cv2.CV_32F)) < 0.3)
    sigma = 0.8 * float(np.clip((gr - cv2.GaussianBlur(gr, (0, 0), 2))[flat].std(), 0.5, 3.0)) if flat.sum() > 2000 else 1.5
    warped += RNG.normal(0, sigma, (OH, OW, 1)).astype(np.float32)
    out = bg.astype(np.float32) * (1 - a) + warped * a
    glow = cv2.GaussianBlur(warped * a, (0, 0), max(4.0, width / 90.0))
    out += glow * (1 - a) * 0.18
    return np.clip(out, 0, 255).astype(np.uint8)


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
        # the screen holds on the next segment's first frame, so the dive hands over to it without repeating time:
        # the vlog's (needs t 0) for the vlog-only cut, the opening's (the GitHub page) for the cut with the setup
        for src, name in (("needs", "bookend_open"), ("opening", "bookend_open_gh")):
            s = frames_of(SRC[src], 0.0, 1, 30)[0]
            encode([pin(np.asarray(Image.open(g[i]).convert("RGB")), s, quad(i)) for i in idx], WORK + f"/out/{name}.mp4")
    else:
        cl = clean.PartyCleaner(WORK)
        s = cl(frames_of(SRC["rec2"], 62.0, 1, 30)[0])   # the party's last frame (calm: the neutral bands are in)
        tl = title_layer()
        # No size jump at the cut: the party shot ends on a crop (shots.py s17's last key, between the menu bar and the
        # Dock), so the pinned screen starts zoomed to exactly that crop and eases out to the whole screen while the
        # camera pulls back. M0 maps a point of the pinned screen to the point of the real screen the party's last frame
        # shows there (through the bookend's first quad and the shot's camera).
        cx, cy, h = END_CROP
        k = h / OH
        C = np.array([[k, 0, cx - OW / 2 * k], [0, k, cy - OH / 2 * k], [0, 0, 1]])
        H0 = cv2.getPerspectiveTransform(np.float32([[0, 0], [SW, 0], [SW, SH], [0, SH]]), np.float32(quad(0)))
        M0 = C @ H0; M0 /= M0[2, 2]
        def eased(i):
            if i >= EASE_FRAMES:
                return s
            e = i / EASE_FRAMES; e = e * e * (3 - 2 * e)
            M = (1 - e) * M0 + e * np.eye(3)
            return cv2.warpPerspective(s, M, (SW, SH), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
        for i in range(total):
            fr = Image.fromarray(pin(np.asarray(Image.open(g[i]).convert("RGB")), eased(i), quad(i))).convert("RGBA")
            a = min(1, max(0, (i - 30) / 24)); lay = tl.copy(); lay.putalpha(lay.getchannel("A").point(lambda v: int(v * a)))
            fr.alpha_composite(lay); out.append(np.asarray(fr.convert("RGB")))
        encode(out, WORK + "/out/bookend_end.mp4")
    print(shot, "ok"); return True


run("open", 120)
run("end", 120)
