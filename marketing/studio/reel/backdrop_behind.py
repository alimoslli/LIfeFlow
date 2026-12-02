#!/usr/bin/env python3
"""Put a still (a real place from the speaker's life) behind the speaker, with them in front.

    python3 reel/backdrop_behind.py <project> <clip> <plate.jpg> [--start 2.9] [--end 99] [--table 0.795]
        [--reveal iris|none] [--push 0.06] [--blur 1.6] [--out <name>]

- the person matte is MediaPipe selfie multiclass (reel/models/selfie_multiclass.tflite), snapped to the edges with a
  guided filter and steadied over time
- only the wall above the table line (--table, fraction of the height) is replaced; the table and their hands stay real
- --reveal iris|cut|fade: iris = the place opens behind their head as a soft circle with a thin gold rim (0.45 s); --push: the place
  drifts closer over the shot (a parallax push, they stay put), --blur: a little depth of field on the place
- writes public/reel/<project>/<out>.mp4 (same timing and sound), copies the transcript and adds it to clips.json

Only for places the owner said yes to (Tyler's store, Dec 2). Never a website, app screens or a made-up place.
"""
import argparse, json, shutil, subprocess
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
    a.add_argument("project"), a.add_argument("clip"), a.add_argument("plate")
    a.add_argument("--start", type=float, default=0.0)
    a.add_argument("--end", type=float, default=1e9)
    a.add_argument("--table", type=float, default=0.795)
    a.add_argument("--reveal", default="iris")
    a.add_argument("--push", type=float, default=0.06)
    a.add_argument("--blur", type=float, default=1.6)
    a.add_argument("--out", default=None)
    o = a.parse_args()
    pub = STUDIO / "public/reel" / o.project
    pdir = STUDIO / "reel/projects" / o.project
    name = o.out or f"{o.clip}-place"
    src = pub / f"{o.clip}.mp4"
    out = pub / f"{name}.mp4"
    seg = vision.ImageSegmenter.create_from_options(
        vision.ImageSegmenterOptions(base_options=mpt.BaseOptions(model_asset_path=str(MODEL)), output_confidence_masks=True)
    )
    cap = cv2.VideoCapture(str(src))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    W, H = int(cap.get(3)), int(cap.get(4))
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    plate = cv2.imread(o.plate)
    plate = cv2.resize(plate, (W, H), interpolation=cv2.INTER_AREA)
    if o.blur > 0:
        plate = cv2.GaussianBlur(plate, (0, 0), o.blur)
    plate = plate.astype(np.float32)
    # rows that may be replaced: the wall above the table edge, with a soft seam
    yy = np.arange(H, dtype=np.float32)[:, None]
    wall = np.clip((o.table * H - yy) / 30.0 + 0.5, 0, 1)
    tmp = out.with_suffix(".silent.mp4")
    enc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-",
         "-c:v", "libx264", "-crf", "15", "-pix_fmt", "yuv420p", str(tmp)],
        stdin=subprocess.PIPE,
    )
    prev = None
    head = None
    end = min(o.end, n / fps)
    i = 0
    while True:
        ok, fr = cap.read()
        if not ok:
            break
        t = i / fps
        if t < o.start - 0.05 or t > end + 0.05:
            enc.stdin.write(fr.tobytes())
            i += 1
            prev = None
            continue
        small = cv2.resize(fr, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
        res = seg.segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(small, cv2.COLOR_BGR2RGB)))
        m = 1.0 - res.confidence_masks[0].numpy_view().astype(np.float32)
        m = cv2.resize(m, (W // 2, H // 2), interpolation=cv2.INTER_LINEAR)
        m = np.clip((m - 0.3) / 0.4, 0, 1)
        m = cv2.ximgproc.guidedFilter(small, m, 6, 1e-3)
        m = np.clip(m, 0, 1)
        # choke the edge a little so the old wall doesn't glow around the hair
        m = cv2.erode(m, np.ones((3, 3), np.uint8)) ** 1.6
        prev = m if prev is None else 0.65 * m + 0.35 * prev
        mm = cv2.resize(prev, (W, H), interpolation=cv2.INTER_LINEAR)
        if head is None:
            # the head: top of the matte, for the iris centre
            rows = np.where(mm.max(1) > 0.5)[0]
            top = rows[0] if len(rows) else H // 3
            cols = np.where(mm[min(H - 1, top + 120)] > 0.5)[0]
            head = (int(cols.mean()) if len(cols) else W // 2, int(top + 160))
        # the place, drifting closer over the shot (parallax push around the head)
        k = (t - o.start) / max(0.1, end - o.start)
        s = 1.0 + o.push * ease(k)
        M = np.float32([[s, 0, head[0] * (1 - s)], [0, s, head[1] * (1 - s)]])
        pl = cv2.warpAffine(plate, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        # reveal: a soft circle opening from behind the head, with a thin gold rim
        rim = np.zeros((H, W), np.float32)
        if o.reveal == "iris":
            r = ease((t - o.start) / 0.45) * np.hypot(W, H)
            d = np.hypot(np.arange(W)[None, :] - head[0], yy - head[1])
            show = np.clip((r - d) / 40.0, 0, 1)
            if r < np.hypot(W, H) * 0.98:
                rim = np.clip(1 - np.abs(d - r) / 10.0, 0, 1) * 0.85
        elif o.reveal == "cut":
            show = np.ones((H, W), np.float32)
        else:
            show = np.full((H, W), ease((t - o.start) / 0.2), np.float32)
        if t > end - 0.2:
            show = show * ease((end - t) / 0.2)
        a_bg = (1 - mm) * wall * show
        f32 = fr.astype(np.float32)
        # edge spill: where the matte is partial, pull the old wall's brightness toward the place's colours
        edge = (np.clip(mm * (1 - mm) * 4, 0, 1) * wall * show)[..., None]
        f32 = f32 * (1 - 0.6 * edge) + np.minimum(f32, pl) * 0.6 * edge
        comp = f32 * (1 - a_bg[..., None]) + pl * a_bg[..., None]
        gold = np.array([122, 215, 255], np.float32)
        ar = (rim * (1 - mm) * wall)[..., None]
        comp = comp * (1 - ar) + gold * ar
        enc.stdin.write(np.clip(comp, 0, 255).astype(np.uint8).tobytes())
        i += 1
    enc.stdin.close()
    enc.wait()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-i", str(src), "-map", "0:v", "-map", "1:a?", "-c:v", "copy", "-c:a", "copy",
                    "-movflags", "+faststart", str(out)], check=True)
    tmp.unlink()
    shutil.copy(pdir / f"{o.clip}.words.json", pdir / f"{name}.words.json")
    clips = json.loads((pdir / "clips.json").read_text())
    clips[name] = {**clips[o.clip], "file": f"reel/{o.project}/{name}.mp4"}
    (pdir / "clips.json").write_text(json.dumps(clips, indent=1))
    print(out, i, "frames")


if __name__ == "__main__":
    main()
