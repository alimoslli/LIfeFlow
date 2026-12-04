"""Step 3: finish a scene.py render into the post: phone-camera look on the room, then the ORIGINAL screen and the ORIGINAL
caption/logo pixels on top (nothing on the screen or in the overlay is redrawn).

  python3 post.py <photo.jpg> <prep dir> <render.png> <out.jpg> [--darken 0.45] [--grain 1.0]
"""
import argparse
import json
import os

import cv2
import numpy as np
from PIL import Image


def main():
    p = argparse.ArgumentParser()
    p.add_argument("photo")
    p.add_argument("prep")
    p.add_argument("render")
    p.add_argument("out")
    p.add_argument("--darken", type=float, default=0.45, help="soft local darkening of the room behind the caption and logo")
    p.add_argument("--grain", type=float, default=1.0)
    p.add_argument("--vignette", type=float, default=0.30)
    a = p.parse_args()

    orig = cv2.imread(a.photo).astype(np.float32) / 255
    H, W = orig.shape[:2]
    prep = json.load(open(os.path.join(a.prep, "prep.json")))
    quad = np.float32(prep["quad"])
    over = cv2.imread(os.path.join(a.prep, "overlay.png"), cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255

    r = cv2.imread(a.render, cv2.IMREAD_UNCHANGED)[..., :3].astype(np.float32) / 65535
    rc = np.float32(json.load(open(os.path.splitext(a.render)[0] + ".json"))["corners"])
    if r.shape[:2] != (H, W):
        r = cv2.resize(r, (W, H), interpolation=cv2.INTER_CUBIC)
    # 1. the last pixel or two: warp the room so its screen corners sit exactly on the original ones
    Hm = cv2.getPerspectiveTransform(rc, quad)
    room = cv2.warpPerspective(r, Hm, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

    # 2. phone look: a touch of softness, lens vignette, soft local darkening behind the caption, processed sensor grain
    room = cv2.GaussianBlur(room, (0, 0), 0.7)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rr = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 * 0.55 + ((yy - H / 2) / (H / 2)) ** 2 * 0.45)
    room *= (1 - a.vignette * np.clip(rr, 0, 1.2) ** 2.4)[..., None]
    if a.darken > 0:
        mk = cv2.dilate((over > 0.15).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))).astype(np.float32)
        mk = cv2.GaussianBlur(mk, (0, 0), 38)
        mk = np.clip(mk / max(mk.max(), 1e-6) * 1.4, 0, 1)
        room *= (1 - a.darken * mk)[..., None]
    rng = np.random.default_rng(7)
    lum = room.mean(2, keepdims=True)
    n_l = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), 0.65)[..., None]
    n_c = cv2.GaussianBlur(rng.normal(0, 1, (H, W, 3)).astype(np.float32), (0, 0), 1.2)
    sigma = (0.0035 + 0.018 * np.sqrt(np.clip(lum, 0, 1))) * a.grain
    room = room + n_l * sigma * 1.6 + n_c * sigma * 0.5

    # 3. the ORIGINAL screen, inside the original quad (2 px out so the original's own screen edge comes along), anti-aliased
    ss = 4
    m = np.zeros((H * ss, W * ss), np.uint8)
    cv2.fillPoly(m, [np.int32(np.round(quad * ss))], 255, lineType=cv2.LINE_AA)
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 2 * ss + 1, 2 * 2 * ss + 1)))
    scr = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255
    out = orig * scr + room * (1 - scr)
    # 4. the ORIGINAL caption and app icon, pixel for pixel
    A = over[..., None]
    out = orig * A + out * (1 - A)
    # 4:4:4 chroma so the thin coloured caption strokes don't pick up the room's colour
    rgb = np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)[..., ::-1]
    Image.fromarray(np.ascontiguousarray(rgb)).save(a.out, quality=95, subsampling=0)
    print("saved", a.out)


if __name__ == "__main__":
    main()
