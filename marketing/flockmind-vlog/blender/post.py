"""Lens, film and screen composite for each rendered frame (numpy + OpenCV, CPU).

From marketing/flockmind-3d/blender/post.py (depth of field from the depth pass with round bokeh, bloom, vignette, grain),
plus the screen: the frame is finished first, then the screen matte (an AOV from Blender) lays down
  - green: exact #00ff00 with antialiased edges (nothing of the grade, grain or glow on it), and
  - test:  the test card, sampled through the screen-UV AOV (Blender's own projection, independent of the corner JSON),
           with the corner JSON drawn on top as small magenta rings, so a mismatch shows at a glance.
"""
import math

import bpy
import cv2
import numpy as np

LEVELS = [0.0, 1.2, 2.2, 3.5, 5.5, 8.0, 11.5, 16.0, 22.0, 30.0, 40.0]
GREEN_BGR = np.array([0.0, 1.0, 0.0], np.float32)


def disk(r):
    if r < 0.6:
        return None
    n = int(math.ceil(r))
    y, x = np.mgrid[-n:n + 1, -n:n + 1].astype(np.float32)
    d = np.sqrt(x * x + y * y)
    k = np.clip(r + 0.5 - d, 0, 1)
    return k / k.sum()


KERNELS = {}


def blur(img, r):
    if r not in KERNELS:
        KERNELS[r] = disk(r)
    k = KERNELS[r]
    return img if k is None else cv2.filter2D(img, -1, k, borderType=cv2.BORDER_REFLECT)


def read_exr(path, channels=1):
    im = bpy.data.images.load(path, check_existing=False)
    w, h = im.size
    px = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    d = px.reshape(h, w, 4)[::-1]  # Blender stores rows bottom-up
    return np.ascontiguousarray(d[..., 0] if channels == 1 else d[..., :channels])


def coc_px(z, focus, fstop, lens_mm, sensor_mm, height_px):
    f = lens_mm / 1000.0
    A = f / fstop
    z = np.maximum(z, 1e-3)
    c = A * f * np.abs(z - focus) / (z * max(focus - f, 1e-4))
    return c / (sensor_mm / 1000.0) * height_px * 0.5


def load_card(path):
    im = cv2.imread(path, cv2.IMREAD_COLOR)
    return None if im is None else im.astype(np.float32) / 255.0


def lens(lin, z, focus, fstop, lens_mm, h, scale):
    """Depth of field by gathering from disc-blurred copies. Out-of-focus pixels get a highlight boost (round, glowing bokeh);
    the near layer's blur radius is spread over its neighbours so blurry foreground edges soften over what's behind them."""
    coc = coc_px(z, focus, fstop, lens_mm, 36.0, h) / scale  # in full-resolution pixels
    coc = np.clip(coc, 0, LEVELS[-1])
    near = (z < focus).astype(np.float32)
    nc = coc * near
    rmax = float(nc.max()) * scale
    if rmax > 1.5:
        k = int(math.ceil(rmax))
        spread = cv2.dilate(nc, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k + 1, 2 * k + 1)))
        spread = cv2.GaussianBlur(spread, (0, 0), max(1.0, k / 2))
        coc = np.maximum(coc, spread * 0.85)
    lum = lin.max(axis=2)
    boost = 1.0 + 4.0 * np.clip((lum - 0.45) / 0.55, 0, 1) ** 2 * np.clip((coc - 2.0) / 6.0, 0, 1)
    out = level_blend_scaled(lin * boost[..., None], coc, [x * scale for x in LEVELS])
    return out / (1.0 + 0.12 * np.maximum(out - 1.0, 0))


def level_blend_scaled(img, coc, lv):
    """Per-pixel blend between disc-blurred copies of img by blur radius. coc is in full-resolution level units; lv are the
    matching radii at this resolution."""
    out = np.zeros_like(img)
    wsum = np.zeros(coc.shape, np.float32)
    for i, r in enumerate(LEVELS):
        lo = LEVELS[i - 1] if i else -1.0
        hi = LEVELS[i + 1] if i + 1 < len(LEVELS) else 1e9
        w = np.where(coc <= r, np.clip((coc - lo) / max(r - lo, 1e-3), 0, 1), np.clip((hi - coc) / max(hi - r, 1e-3), 0, 1)).astype(np.float32)
        if not w.any():
            continue
        out += blur(img, round(lv[i], 2)) * w[..., None]
        wsum += w
    return out / np.maximum(wsum, 1e-4)[..., None]


def process(beauty_png, raw_dir, prefix, out_green, out_test, card, focus, fstop, lens_mm, seed, corners=None, grain=1.0):
    src = cv2.imread(beauty_png, cv2.IMREAD_UNCHANGED)
    bgr = src[..., :3].astype(np.float32) / (65535.0 if src.dtype == np.uint16 else 255.0)
    h, w = bgr.shape[:2]
    scale = h / 1920.0
    z = read_exr(f"{raw_dir}/{prefix}z.exr")
    uv = read_exr(f"{raw_dir}/{prefix}uv.exr", 3)
    mask = uv[..., 2]
    lin = bgr ** 2.2
    out = lens(lin, z, focus, fstop, lens_mm, h, scale)
    m = np.clip((mask - 0.002) / 0.995, 0, 1)
    # bloom from what is bright after the lens, plus a faint neutral haze from the screen itself (the recording's glow)
    bright = np.maximum(out - 0.65, 0)
    bloom = cv2.GaussianBlur(bright, (0, 0), h * 0.006) * 0.35 + cv2.GaussianBlur(bright, (0, 0), h * 0.025) * 0.25
    scr = np.dstack([m * 0.9, m * 0.85, m * 0.8]).astype(np.float32)
    haze = cv2.GaussianBlur(scr, (0, 0), h * 0.012) * 0.05 + cv2.GaussianBlur(scr, (0, 0), h * 0.05) * 0.04
    out = out + bloom + haze
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rr = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 * 0.55 + ((yy - h / 2) / (h / 2)) ** 2 * 0.55)
    out = out * (1 - 0.24 * np.clip(rr - 0.35, 0, 1) ** 1.6)[..., None]
    disp = np.clip(out, 0, 1) ** (1 / 2.2)
    rng = np.random.default_rng(seed * 7919 + 13)
    g = rng.normal(0, 1, (h, w)).astype(np.float32)
    g = cv2.GaussianBlur(g, (0, 0), 0.65 * max(scale, 0.5))
    g = g / (g.std() + 1e-6)
    L = disp.mean(axis=2)
    amt = grain * (0.008 * (1 - L) + 0.003)
    disp = disp + (g * amt)[..., None]
    disp = np.clip(disp, 0, 1)
    mm = m[..., None]
    green = disp * (1 - mm) + GREEN_BGR * mm
    green[m >= 1.0] = GREEN_BGR  # exact key colour wherever the screen fully covers the pixel
    cv2.imwrite(out_green, np.clip(green * 255 + 0.5, 0, 255).astype(np.uint8))
    if out_test:
        if card is not None:
            ch, cw = card.shape[:2]
            safe = np.maximum(mask, 1e-4)
            u = np.clip(uv[..., 0] / safe, 0, 1)
            v = np.clip(uv[..., 1] / safe, 0, 1)
            tex = cv2.remap(card, (u * (cw - 1)).astype(np.float32), ((1 - v) * (ch - 1)).astype(np.float32), cv2.INTER_LINEAR)
        else:
            tex = np.full_like(disp, 0.5)
        test = disp * (1 - mm) + tex * mm
        test = np.clip(test * 255 + 0.5, 0, 255).astype(np.uint8)
        if corners:
            for x, y in corners:
                X, Y = int(round(x * scale)), int(round(y * scale))
                if -20 <= X <= w + 20 and -20 <= Y <= h + 20:
                    cv2.circle(test, (X, Y), max(3, int(9 * scale)), (255, 0, 255), max(1, int(2 * scale)), cv2.LINE_AA)
        cv2.imwrite(out_test, test)
