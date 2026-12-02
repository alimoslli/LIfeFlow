"""Lens and film post-process for each rendered frame (numpy + OpenCV, CPU): depth of field from the depth pass with round
bokeh, a soft bloom, a gentle vignette and film grain. EEVEE's own depth of field is far slower on this machine."""
import math

import bpy
import cv2
import numpy as np

LEVELS = [0.0, 1.2, 2.2, 3.5, 5.5, 8.0, 11.5, 16.0, 22.0, 30.0, 40.0]


def disk(r):
    if r < 0.6:
        return None
    n = int(math.ceil(r))
    y, x = np.mgrid[-n:n + 1, -n:n + 1].astype(np.float32)
    d = np.sqrt(x * x + y * y)
    k = np.clip(r + 0.5 - d, 0, 1)  # anti-aliased disc
    return k / k.sum()


KERNELS = {r: disk(r) for r in LEVELS}


def blur(img, r):
    k = KERNELS.get(r)
    return img if k is None else cv2.filter2D(img, -1, k, borderType=cv2.BORDER_REFLECT)


def read_depth(path):
    im = bpy.data.images.load(path, check_existing=False)
    w, h = im.size
    px = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    d = px.reshape(h, w, 4)[::-1, :, 0]  # Blender stores rows bottom-up
    return np.ascontiguousarray(d)


def coc_px(z, focus, fstop, lens_mm, sensor_mm, height_px):
    f = lens_mm / 1000.0
    A = f / fstop
    z = np.maximum(z, 1e-3)
    c = A * f * np.abs(z - focus) / (z * max(focus - f, 1e-4))  # metres on the sensor
    return c / (sensor_mm / 1000.0) * height_px * 0.5  # radius in pixels


def level_blend(img, coc):
    """Per-pixel pick between disc-blurred copies of img by its blur radius (linear blend between neighbouring levels)."""
    out = np.zeros_like(img)
    wsum = np.zeros(coc.shape, np.float32)
    for i, r in enumerate(LEVELS):
        lo = LEVELS[i - 1] if i else -1.0
        hi = LEVELS[i + 1] if i + 1 < len(LEVELS) else 1e9
        w = np.where(coc <= r, np.clip((coc - lo) / max(r - lo, 1e-3), 0, 1), np.clip((hi - coc) / max(hi - r, 1e-3), 0, 1)).astype(np.float32)
        if not w.any():
            continue
        out += blur(img, r) * w[..., None]
        wsum += w
    return out / np.maximum(wsum, 1e-4)[..., None]


def process(beauty_png, depth_exr, out_png, focus, fstop, lens_mm, frame, sensor_mm=36.0, grain=1.0):
    bgr = cv2.imread(beauty_png, cv2.IMREAD_COLOR).astype(np.float32) / 255.0
    h, w = bgr.shape[:2]
    lin = bgr ** 2.2
    # let the bright bits carry more energy so out-of-focus lights become round, glowing discs
    lum = lin.max(axis=2)
    boost = 1.0 + 5.0 * np.clip((lum - 0.55) / 0.45, 0, 1) ** 2
    lin_b = lin * boost[..., None]
    z = read_depth(depth_exr)
    if z.shape != (h, w):
        z = cv2.resize(z, (w, h), interpolation=cv2.INTER_NEAREST)
    coc = coc_px(z, focus, fstop, lens_mm, sensor_mm, h)
    coc = np.clip(coc, 0, LEVELS[-1])
    near = (z < focus).astype(np.float32)
    # background and in-focus: gather by own blur radius (keep sharp things from bleeding outward)
    back = level_blend(lin_b, coc * (1 - near))
    # foreground: blur the near layer with its alpha so it spreads over what's behind it
    coc_n = cv2.dilate(coc * near, np.ones((5, 5), np.uint8))
    rmax = float(coc_n.max())
    if rmax > 1.0:
        r = min(LEVELS, key=lambda L: abs(L - rmax * 0.8))
        a = near * np.clip(coc_n / 3.0, 0, 1)
        fg = blur(lin_b * a[..., None], r)
        fa = blur(a, r)
        fa = np.clip(fa * 1.15, 0, 1)
        fgc = fg / np.maximum(blur(a, r), 1e-4)[..., None]
        out = back * (1 - fa[..., None]) + fgc * fa[..., None]
    else:
        out = back
    # undo the highlight boost softly (keeps bokeh bright but bounded)
    out = out / (1.0 + 0.12 * np.maximum(out - 1.0, 0))
    # bloom from what is bright after the lens
    bright = np.maximum(out - 0.65, 0)
    bloom = cv2.GaussianBlur(bright, (0, 0), h * 0.006) * 0.35 + cv2.GaussianBlur(bright, (0, 0), h * 0.025) * 0.25
    out = out + bloom
    # vignette
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rr = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 * 0.55 + ((yy - h / 2) / (h / 2)) ** 2 * 0.55)
    out = out * (1 - 0.22 * np.clip(rr - 0.35, 0, 1) ** 1.6)[..., None]
    disp = np.clip(out, 0, 1) ** (1 / 2.2)
    # film grain: fine, slightly soft, stronger in the shadows and mids
    rng = np.random.default_rng(frame * 7919 + 13)
    g = rng.normal(0, 1, (h, w)).astype(np.float32)
    g = cv2.GaussianBlur(g, (0, 0), 0.65)
    g = g / (g.std() + 1e-6)
    L = disp.mean(axis=2)
    amt = grain * (0.018 * (1 - L) + 0.008)
    disp = disp + (g * amt)[..., None]
    cv2.imwrite(out_png, np.clip(disp * 255 + 0.5, 0, 255).astype(np.uint8))
