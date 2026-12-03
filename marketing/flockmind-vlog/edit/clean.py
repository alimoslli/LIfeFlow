"""Per-frame privacy cleaning of Ali's real recordings. Only Flockmind's own pixels (and the pointer) are kept from a
recording; everything an app window showed is replaced by the made-up project (layers rendered by src/r3plate.js).
Never import this with a different plate: the plates are the only content that may show."""
import numpy as np
import cv2
from PIL import Image

W = None  # work dir, set by edit.py


def load(path, alpha=False):
    im = Image.open(path).convert("RGBA" if alpha else "RGB")
    return np.asarray(im).copy()


class Rec3Cleaner:
    """rec3: the Claude app (static text), the treehouse on the right edge, the nest list, Egg Toss, the "You" bird."""

    def __init__(self, work):
        self.median = load(work + "/plates/r3_median.png").astype(np.int16)
        self.plate = load(work + "/syn/r3plate/stills/t0.00.png")
        pl = load(work + "/syn/r3plate/stills/t0.03.png", alpha=True)
        ys, xs = np.where(pl[:, :, 3] > 0)
        self.plac = pl[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        self.plac_anchor = (735 * 2 - xs.min(), ys.max() + 1)  # centre x, bottom (placard px inside the crop)
        li = load(work + "/syn/r3plate/stills/t0.07.png", alpha=True)
        ys, xs = np.where(li[:, :, 3] > 0)
        self.list = li[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        self.list_xy = (xs.min(), ys.min())
        self.zone = np.zeros(self.median.shape[:2], bool)
        self.zone[150:, 1850:] = True  # Flockmind lives on the right edge in rec3; the pointer and egg stay here too
        self.work = work
        self.band = None  # built on first use (see _open_layers)
        self.k = 0

    # In rec3 the app (an older build) opened the "Done today" list over the perch. v1.1.95 opens it under the home, so the
    # birds stay in view: the made-up list goes there, the perch band it covered comes from the 2.4 s just before it opened
    # (the sleeping birds' own loop length), and the real pointer is lifted off the real list and put back on top.
    OLD = (2223, 411, 2851, 1159)          # the real list's box (+14 px)
    BAND = (480, 840)                      # the perch rows inside it
    OPEN_T0, LOOP = 1.9, 2.4               # loop source: rec3 1.9-4.3 s (list still closed, pointer at the nest)

    def _open_layers(self):
        import subprocess
        src = self.work + "/../vlog_src/rec3.mov"
        def frames(t0, dur, fps):
            p = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t0), "-t", str(dur), "-i", src, "-vf", f"fps={fps}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True)
            return np.frombuffer(p.stdout, np.uint8).reshape(-1, 1912, 2940, 3)
        x0, y0, x1, y1 = self.OLD
        self.band = [self._clean(f)[0][self.BAND[0]:self.BAND[1], x0:x1].copy() for f in frames(self.OPEN_T0, self.LOOP, 60)]

    def _clean(self, fr):
        d = np.abs(fr.astype(np.int16) - self.median).sum(2) > 40
        d &= self.zone
        d = drop_specks(d, 90)
        d = cv2.dilate(d.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        # Flockmind's home, perch and nest always come from the recording (plain background there)
        home = np.zeros_like(d); home[500:840, 2540:] = True
        bg = np.abs(fr.astype(np.int16) - 23).sum(2) > 18
        d |= home & cv2.dilate(bg.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        you = np.zeros_like(d); you[1560:1790, 2640:2810] = True
        d |= you & bg
        out = np.where(d[:, :, None], fr, self.plate)
        # the "You" placard: find the real one (cream) and cover it with the made-up one
        reg = fr[1500:1720, 2600:2900].astype(int)
        cream = (reg[:, :, 0] > 200) & (reg[:, :, 1] > 195) & (reg[:, :, 2] < 225) & (reg[:, :, 0] - reg[:, :, 2] > 22) & (np.abs(reg[:, :, 0] - reg[:, :, 1]) < 28)
        if cream.sum() > 400:
            ys, xs = np.where(cream)
            y0b, y1b, x0b, x1b = 1500 + ys.min() - 6, 1500 + ys.max() + 4, 2600 + xs.min() - 5, 2600 + xs.max() + 5
            out[y0b:y1b, x0b:x1b] = self.plate[y0b:y1b, x0b:x1b]
            cx = 2600 + (xs.min() + xs.max()) // 2
            out = paste(out, self.plac, cx - self.plac.shape[1] // 2, 1500 + ys.min() - 5)
        return out, d, home

    def __call__(self, fr):
        out, d, home = self._clean(fr)
        box = fr[440:1120, 2260:2820].astype(int)
        if ((box[:, :, 0] > 240) & (box[:, :, 1] > 235) & (box[:, :, 2] > 220)).mean() <= 0.5:
            self.k = 0
            return out
        if self.band is None:
            self._open_layers()
        x0, y0, x1, y1 = self.OLD
        out = out.copy()
        out[y0:y1, x0:x1] = self.plate[y0:y1, x0:x1]
        out[self.BAND[0]:self.BAND[1], x0:x1] = self.band[self.k % len(self.band)]
        self.k += 1
        # the real home (house, nest, badge) right of the old box stays from the recording via `d`; the list goes under it
        out = paste(out, self.list, *self.list_xy)
        # the pointer: its pure-black core (the real list's ink is #2a2433, never this dark) plus its white rim; nothing else
        sub = fr[y0:y1, x0:x1].astype(np.int16)
        core = sub.max(2) < 22
        n, lab, st, _ = cv2.connectedComponentsWithStats(core.astype(np.uint8), connectivity=8)
        keep = np.zeros(n, bool)
        keep[1:] = (st[1:, cv2.CC_STAT_AREA] >= 40) & (st[1:, cv2.CC_STAT_AREA] <= 1500) & (st[1:, cv2.CC_STAT_HEIGHT] < 60) & (st[1:, cv2.CC_STAT_WIDTH] < 45)
        pm = keep[lab]
        pm |= (cv2.dilate(pm.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0) & (sub.min(2) > 225)
        reg = out[y0:y1, x0:x1]
        reg[pm] = fr[y0:y1, x0:x1][pm]
        return out


def drop_specks(m, min_area):
    """Keep only connected blobs of at least min_area px (birds, the egg, the pointer); compression noise on text goes."""
    n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=8)
    keep = np.zeros(n, bool); keep[1:] = st[1:, cv2.CC_STAT_AREA] >= min_area
    return keep[lab]


def paste(base, rgba, x, y):
    h, w = rgba.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(base.shape[1], x + w), min(base.shape[0], y + h)
    if x1 <= x0 or y1 <= y0:
        return base
    a = rgba[y0 - y:y1 - y, x0 - x:x1 - x]
    al = a[:, :, 3:4].astype(np.float32) / 255
    base = base.copy()
    base[y0:y1, x0:x1] = (a[:, :, :3] * al + base[y0:y1, x0:x1] * (1 - al)).astype(np.uint8)
    return base


class MurmurationCleaner:
    """rec1 ~229-249 s: the flock swirling over the Claude app. Real birds = pixels that differ from the clip's median
    (the window is static); everything else is the made-up app. Used only inside the content column (home out of frame)."""

    def __init__(self, work, median_path):
        self.median = load(median_path).astype(np.int16)
        self.plate = load(work + "/syn/r3plate/stills/t0.00.png")

    def __call__(self, fr):
        d = np.abs(fr.astype(np.int16) - self.median).sum(2) > 60
        d[:150] = False; d[:, :660] = False
        d[1590:1700, 2800:2912] = False  # the recording's floating writing-assistant button: never kept (it comes and goes, so the median can miss it)
        d = cv2.morphologyEx(d.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        d = drop_specks(d, 260)
        d = cv2.dilate(d.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        return np.where(d[:, :, None], fr, self.plate)


class PartyCleaner:
    """rec2 desktop shots (the Flockmind window over the Claude app): the Claude sidebar on the left and the desktop's file
    names on the right are blurred to nothing, and the real menu-bar extras and Dock become the neutral ones
    (plates/party_neutral.png). Whatever moves over those bands (the dance floor, light beams, confetti) is kept: the frame's
    difference from the still desktop (plates/r2_tail_median.png) is added onto the neutral plate, and where something
    opaque covers the band (a big difference) the frame itself shows."""
    BANDS = [(0, 64, 1720, 2940), (1759, 1904, 0, 2940)]   # (y0, y1, x0, x1): menu-bar extras, Dock

    def __init__(self, work):
        self.ref = load(work + "/plates/r2_tail_median.png").astype(np.int16)
        self.neu = load(work + "/plates/party_neutral.png").astype(np.int16)

    def __call__(self, fr):
        out = fr.copy()
        for (y0, y1, x0, x1) in self.BANDS:
            f = fr[y0:y1, x0:x1].astype(np.int16)
            diff = f - self.ref[y0:y1, x0:x1]
            if (np.abs(diff).max(2) > 30).mean() > 0.02:
                # the party's dimmed, lit screen: no clean swap is possible, so the band is pixelated to nothing
                # (the shots' cameras stay out of both bands while the party is on; see shots.py s17/s18)
                r = cv2.resize(fr[y0:y1, x0:x1], (max(1, (x1 - x0) // 24), max(1, (y1 - y0) // 24)), interpolation=cv2.INTER_AREA)
                out[y0:y1, x0:x1] = cv2.resize(r, (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR)
                continue
            w = np.clip((np.abs(diff).max(2) - 45) / 40.0, 0, 1)[:, :, None]
            out[y0:y1, x0:x1] = np.clip(w * f + (1 - w) * (self.neu[y0:y1, x0:x1] + diff), 0, 255).astype(np.uint8)
        for (x0, y0, x1, y1) in [(0, 60, 495, 1912), (2650, 60, 2940, 560)]:
            r = out[y0:y1, x0:x1]
            r = cv2.blur(cv2.resize(r, (max(1, (x1 - x0) // 16), max(1, (y1 - y0) // 16)), interpolation=cv2.INTER_AREA), (3, 3))
            out[y0:y1, x0:x1] = (cv2.resize(r, (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR) * 0.8).astype(np.uint8)
        return out
