#!/usr/bin/env python3
"""Put the app's see-through day wheel on the wall behind the speaker (the pier video's hook), with them in front.

    python3 reel/wheel_behind.py <project> <clip> <wheel-frames-dir> [--rise 0.15] [--flip 3.1] [--speed 2]
        [--cx 0.52] [--base 0.56] [--scale 0.85]

- the wheel frames are transparent PNGs of the app's dome turning through the day (marketing/reels/launch-pier/cap_wheel.cjs)
- it rises from behind the speaker's shoulders at --rise s, turns at --speed frames per frame, and flips away at --flip s
- the person matte (MediaPipe selfie multiclass, reel/models/selfie_multiclass.tflite) keeps the speaker in front
- writes public/reel/<project>/<clip>-wheel.mp4 (same timing and sound) and copies the transcript, so cut.py can use it
"""
import argparse, glob, json, shutil, subprocess
from pathlib import Path

import cv2
import numpy as np
import mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

STUDIO = Path(__file__).resolve().parent.parent
MODEL = STUDIO / "reel/models/selfie_multiclass.tflite"


def ease(k):
    k = min(1.0, max(0.0, k))
    return k * k * (3 - 2 * k)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("project"), a.add_argument("clip"), a.add_argument("wheel")
    a.add_argument("--rise", type=float, default=0.15)
    a.add_argument("--flip", type=float, default=3.1)
    a.add_argument("--speed", type=float, default=2.0)
    a.add_argument("--cx", type=float, default=0.52)
    a.add_argument("--base", type=float, default=0.56)
    a.add_argument("--scale", type=float, default=0.85)
    o = a.parse_args()
    pub = STUDIO / "public/reel" / o.project
    pdir = STUDIO / "reel/projects" / o.project
    src = pub / f"{o.clip}.mp4"
    out = pub / f"{o.clip}-wheel.mp4"
    wheel = [cv2.imread(f, cv2.IMREAD_UNCHANGED) for f in sorted(glob.glob(f"{o.wheel}/w*.png"))]
    seg = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(base_options=mpt.BaseOptions(model_asset_path=str(MODEL)), output_confidence_masks=True))
    cap = cv2.VideoCapture(str(src))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    W, H = int(cap.get(3)), int(cap.get(4))
    tmp = out.with_suffix(".silent.mp4")
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-", "-c:v", "libx264", "-crf", "15", "-pix_fmt", "yuv420p", str(tmp)], stdin=subprocess.PIPE)
    prev = None
    i = 0
    while True:
        ok, fr = cap.read()
        if not ok:
            break
        t = i / fps
        # person matte: 1 - background confidence, softened and steadied over time
        rgb = cv2.cvtColor(fr, cv2.COLOR_BGR2RGB)
        res = seg.segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
        m = 1.0 - res.confidence_masks[0].numpy_view().astype(np.float32)
        m = cv2.resize(m, (W, H), interpolation=cv2.INTER_LINEAR)
        m = cv2.GaussianBlur(np.clip((m - 0.35) / 0.4, 0, 1), (0, 0), 2.2)
        prev = m if prev is None else 0.6 * m + 0.4 * prev
        m = prev
        # the wheel: rise (0.5 s), turn, flip away (0.3 s)
        k_in = ease((t - o.rise) / 0.5)
        k_out = ease((t - o.flip) / 0.3)
        comp = fr.astype(np.float32)
        if k_in > 0 and k_out < 1:
            wf = wheel[min(len(wheel) - 1, int(i * o.speed))]
            s = o.scale * W / wf.shape[1]
            sy = s * (1 - k_out)  # flips away by squashing to its base line
            ww, wh = int(wf.shape[1] * s), max(1, int(wf.shape[0] * sy))
            wimg = cv2.resize(wf, (ww, wh), interpolation=cv2.INTER_AREA)
            x0 = int(o.cx * W - ww / 2)
            y0 = int(o.base * H - wh + (1 - k_in) * wh * 0.6)
            layer = np.zeros((H, W, 4), np.float32)
            xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + ww), min(H, y0 + wh)
            if xb > xa and yb > ya:
                layer[ya:yb, xa:xb] = wimg[ya - y0 : yb - y0, xa - x0 : xb - x0].astype(np.float32)
            al = layer[..., 3:4] / 255.0 * k_in
            # a soft glow of the wheel's light on the wall, then the wheel itself
            glow = cv2.GaussianBlur(layer[..., :3] * al, (0, 0), 25)
            comp = comp + glow * 0.35
            comp = comp * (1 - al) + layer[..., :3] * al
            # the speaker stays in front
            comp = comp * (1 - m[..., None]) + fr.astype(np.float32) * m[..., None]
        enc.stdin.write(np.clip(comp, 0, 255).astype(np.uint8).tobytes())
        i += 1
    enc.stdin.close()
    enc.wait()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-i", str(src), "-map", "0:v", "-map", "1:a?", "-c:v", "copy", "-c:a", "copy", "-movflags", "+faststart", str(out)], check=True)
    tmp.unlink()
    shutil.copy(pdir / f"{o.clip}.words.json", pdir / f"{o.clip}-wheel.words.json")
    clips = json.loads((pdir / "clips.json").read_text())
    clips[f"{o.clip}-wheel"] = {**clips[o.clip], "file": f"reel/{o.project}/{o.clip}-wheel.mp4"}
    (pdir / "clips.json").write_text(json.dumps(clips, indent=1))
    print(out, i, "frames")


if __name__ == "__main__":
    main()
