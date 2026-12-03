"""Finish the deliverables once frames are rendered:
  <out>/open_corners.json, end_corners.json   one entry per frame: [[x,y] TL, TR, BR, BL] in 1080x1920 pixels
  <out>/open_test.mp4, end_test.mp4            the test-card versions, H.264, 30 fps
  <out>/stills/                                3 stills
  <out>/making-of/breakdown_*_04_depth, _05_final, _06_green_vs_test  (the passes that come from the main render)
  python3 tools/assemble.py [out_dir]
"""
import glob
import json
import os
import shutil
import subprocess
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "blender"))
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/flockmind-vlog"
N = 120


def corners(shot):
    rows = []
    for f in range(N):
        p = os.path.join(OUT, f"{shot}_corners", f"f{f:04d}.json")
        if not os.path.exists(p):
            print("MISSING", p)
            return
        rows.append(json.load(open(p)))
    with open(os.path.join(OUT, f"{shot}_corners.json"), "w") as fh:
        fh.write("[\n" + ",\n".join(json.dumps(r) for r in rows) + "\n]\n")
    print("wrote", f"{shot}_corners.json", len(rows))


def video(shot):
    frames = sorted(glob.glob(os.path.join(OUT, f"{shot}_test", "f*.png")))
    if len(frames) < N:
        print("MISSING frames for", shot, len(frames))
        return
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-framerate", "30", "-i", os.path.join(OUT, f"{shot}_test", "f%04d.png"),
                    "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-pix_fmt", "yuv420p", "-movflags", "+faststart", os.path.join(OUT, f"{shot}_test.mp4")], check=True)
    print("wrote", f"{shot}_test.mp4")


def stills():
    d = os.path.join(OUT, "stills")
    os.makedirs(d, exist_ok=True)
    for name, src in (("still_1_open_f0000.png", "open_green/f0000.png"), ("still_2_open_f0060.png", "open_green/f0060.png"), ("still_3_end_f0119.png", "end_green/f0119.png")):
        s = os.path.join(OUT, src)
        if os.path.exists(s):
            shutil.copy(s, os.path.join(d, name))


def panels(frames=(0, 60, 100)):
    import post  # needs bpy for EXR
    mo = os.path.join(OUT, "making-of")
    for f in frames:
        zp = os.path.join(OUT, "raw", "open", f"f{f:04d}_z.exr")
        g = os.path.join(OUT, "open_green", f"f{f:04d}.png")
        t = os.path.join(OUT, "open_test", f"f{f:04d}.png")
        if not (os.path.exists(zp) and os.path.exists(g) and os.path.exists(t)):
            print("panels: frame", f, "not rendered yet")
            continue
        z = post.read_exr(zp)
        lz = np.log(np.clip(z, 0.05, 60.0))
        lo, hi = np.percentile(lz, 1), np.percentile(lz, 99)
        n = 1 - np.clip((lz - lo) / max(hi - lo, 1e-3), 0, 1)
        depth = cv2.applyColorMap((n * 255).astype(np.uint8), cv2.COLORMAP_INFERNO)
        cv2.imwrite(os.path.join(mo, f"breakdown_f{f:04d}_04_depth.png"), depth)
        shutil.copy(g, os.path.join(mo, f"breakdown_f{f:04d}_05_final.png"))
        a, b = cv2.imread(g), cv2.imread(t)
        half = lambda im: cv2.resize(im, (540, 960), interpolation=cv2.INTER_AREA)
        canvas = np.full((1920, 1080, 3), 12, np.uint8)
        canvas[480:1440, 0:540] = half(a)
        canvas[480:1440, 540:1080] = half(b)
        for x, label in ((20, "green screen (key)"), (560, "test card (check)")):
            cv2.putText(canvas, label, (x, 460), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (230, 230, 230), 2, cv2.LINE_AA)
        cv2.imwrite(os.path.join(mo, f"breakdown_f{f:04d}_06_green_vs_test.png"), canvas)
        print("panels", f)


def turntable():
    d = os.path.join(OUT, "making-of", "turntable")
    if len(glob.glob(os.path.join(d, "t*.png"))) >= 120:
        subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-framerate", "30", "-i", os.path.join(d, "t%04d.png"), "-c:v", "libx264", "-crf", "16",
                        "-pix_fmt", "yuv420p", "-movflags", "+faststart", os.path.join(OUT, "making-of", "turntable.mp4")], check=True)
        print("wrote turntable.mp4")


def progress():
    """A 'rendering' montage: every finished frame in render order, labelled with its frame number and render time from the log."""
    log = os.path.join(OUT, "making-of", "render_log.txt")
    d = os.path.join(OUT, "making-of", "progress")
    os.makedirs(d, exist_ok=True)
    i = 0
    for line in open(log):
        parts = line.split()
        if len(parts) < 5 or parts[1] != "FRAME":
            continue
        shot, f, secs = parts[2], int(parts[3]), parts[4]
        im = cv2.imread(os.path.join(OUT, f"{shot}_green", f"f{f:04d}.png"))
        if im is None:
            continue
        cv2.rectangle(im, (0, 1800), (1080, 1920), (12, 12, 12), -1)
        cv2.putText(im, f"{parts[0]}  {'opening' if shot == 'open' else 'ending'}  frame {f + 1}/120  {secs}", (36, 1875), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (235, 235, 235), 2, cv2.LINE_AA)
        cv2.imwrite(os.path.join(d, f"p{i:04d}.png"), im)
        i += 1
    if i:
        subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-framerate", "24", "-i", os.path.join(d, "p%04d.png"), "-c:v", "libx264", "-crf", "18",
                        "-pix_fmt", "yuv420p", "-movflags", "+faststart", os.path.join(OUT, "making-of", "render_progress.mp4")], check=True)
        print("wrote render_progress.mp4", i)


if __name__ == "__main__":
    turntable()
    progress()
    for s in ("open", "end"):
        corners(s)
        video(s)
    stills()
    panels()
