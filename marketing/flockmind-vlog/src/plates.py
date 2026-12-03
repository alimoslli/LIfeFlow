"""Clean UI plates for the synthetic screens: Ali's real app frames (temporal medians) with every personal word removed.
Only generic app chrome stays (window controls, icons, the input box, the model menu). The made-up project is drawn on top
in the browser (claude.js / codex.js). Run: python3 -I src/plates.py <workdir>"""
import sys
import numpy as np
from PIL import Image

W = sys.argv[1]
P = W + "/plates/"


def fill(a, box, c):
    x0, y0, x1, y1 = box
    a[y0:y1, x0:x1] = c


# ---- Claude app (fullscreen), from rec3
m = np.asarray(Image.open(P + "r3_median.png").convert("RGB")).copy()
Image.fromarray(m[1600:1690, 2810:2900]).save(P + "g_sticker.png")  # the Grammarly button (generic)
fill(m, (660, 78, 915, 142), 23)          # chat title
fill(m, (12, 612, 636, 1262), 29)         # project + chat list
fill(m, (18, 1832, 560, 1906), 29)        # account name and avatar
fill(m, (645, 156, 2940, 1742), 23)       # the conversation, the home, the "You" bird
fill(m, (2600, 1742, 2938, 1912), 23)     # right of the model menu (the You bird's feet)
fill(m, (2919, 1700, 2938, 1900), 23)     # scrollbar
Image.fromarray(m).save(P + "claude_base.png")

# ---- Codex app (a normal window with the menu bar and Dock), from rec1 0.3-4.5 s
c = np.asarray(Image.open(P + "r1_codex_median.png").convert("RGB")).copy()
S = 1.47
def b(x0, y0, x1, y1):
    return (round(x0 * S), round(y0 * S), round(x1 * S), round(y1 * S))
fill(c, b(14, 410, 56, 830), 25)          # the window behind: its truncated chat names
fill(c, b(20, 1150, 52, 1185), 25)        # its avatar
fill(c, b(135, 275, 530, 312), 27)        # pinned chat
fill(c, b(132, 445, 532, 1192), 27)       # recent chats
fill(c, b(68, 1148, 110, 1185), 27)       # account initials
fill(c, b(560, 60, 1100, 95), 22)         # title
fill(c, b(556, 98, 2000, 1036), 22)       # conversation + the old home overlay
fill(c, b(556, 46, 1790, 98), 22)         # the conversation seen through the title bar
fill(c, b(556, 1018, 1080, 1044), 22)
fill(c, b(1700, 1150, 1800, 1185), 22)    # (nothing personal; keeps the composer edge clean)
fill(c, b(1078, 1028, 1995, 1040), 22)
# Dock badges (unread counts) are inpainted away
import cv2
y0 = round(1200 * S)
red = (c[:, :, 0].astype(int) > 180) & (c[:, :, 1] < 90) & (c[:, :, 2] < 90)
red[:y0] = False
mask = cv2.dilate(red.astype(np.uint8) * 255, np.ones((9, 9), np.uint8))
c = cv2.inpaint(c, mask, 7, cv2.INPAINT_TELEA)
Image.fromarray(c).save(P + "codex_base.png")


# ---- Neutral desktop chrome. The recording's menu-bar extras and Dock are someone's real setup, so every plate that shows
# them gets plain, generic ones instead: a developer's Dock (Finder, Safari, Messages, Mail, Calendar, Notes, Terminal,
# Claude, Codex, System Settings, Flockmind | Trash) and battery, Wi-Fi, Spotlight, Control Centre and a clock with no date.
# Only Apple's own system icons are reused from the plate (Finder, Safari, Settings, Terminal, Trash) plus the app's icon.
from PIL import ImageDraw, ImageFont, ImageFilter

SS = 4                                          # supersampling for the drawn icons
DOCK_Y0, DOCK_Y1 = 1759, 1904                   # the shelf band (below the windows)
ICON, PITCH, SEP = 84, 110, 50                  # icon size, spacing, extra room the separator takes
SHELF = 24
FONT = "/usr/share/fonts/opentype/inter/Inter-Medium.otf"
FONT_B = "/usr/share/fonts/opentype/inter/Inter-Bold.otf"


def squircle(size, top, bottom):
    n = size * SS
    g = np.linspace(0, 1, n)[:, None, None]
    col = (np.array(top)[None, None, :] * (1 - g) + np.array(bottom)[None, None, :] * g).repeat(n, 1)
    im = Image.fromarray(col.astype(np.uint8), "RGB").convert("RGBA")
    m = Image.new("L", (n, n), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, n - 1, n - 1), radius=int(n * 0.225), fill=255)
    im.putalpha(m)
    return im


def done(im, size=ICON):
    return im.resize((size, size), Image.LANCZOS)


def icon_messages():
    im = squircle(ICON, (110, 236, 120), (24, 186, 52)); d = ImageDraw.Draw(im); n = ICON * SS
    d.ellipse((n * .17, n * .2, n * .83, n * .72), fill="white")
    d.polygon([(n * .27, n * .6), (n * .22, n * .8), (n * .42, n * .68)], fill="white")
    return done(im)


def icon_mail():
    im = squircle(ICON, (66, 170, 255), (20, 104, 245)); d = ImageDraw.Draw(im); n = ICON * SS
    box = (n * .19, n * .3, n * .81, n * .7)
    d.rectangle(box, fill="white")
    d.line([(box[0], box[1]), (n * .5, n * .53), (box[2], box[1])], fill=(150, 196, 255), width=int(n * .035))
    return done(im)


def icon_calendar():
    im = squircle(ICON, (255, 255, 255), (238, 238, 240)); d = ImageDraw.Draw(im); n = ICON * SS
    d.rectangle((0, n * .16, n, n * .3), fill=(255, 69, 58))
    for r in range(3):
        for c in range(4):
            x, y = n * (.24 + c * .174), n * (.46 + r * .15)
            d.rounded_rectangle((x - n * .05, y - n * .04, x + n * .05, y + n * .04), radius=n * .015, fill=(206, 206, 212))
    return done(im)


def icon_notes():
    im = squircle(ICON, (255, 252, 240), (246, 240, 222)); d = ImageDraw.Draw(im); n = ICON * SS
    d.rectangle((0, 0, n, n * .24), fill=(255, 210, 48))
    for k in range(4):
        y = n * (.42 + k * .13)
        d.line([(n * .16, y), (n * .84, y)], fill=(214, 208, 192), width=int(n * .02))
    return done(im)


def icon_claude():
    im = squircle(ICON, (222, 128, 96), (204, 108, 78)); d = ImageDraw.Draw(im); n = ICON * SS
    cx = cy = n / 2
    for k in range(12):
        a = np.pi * 2 * k / 12 + 0.13
        r1 = n * (.3 if k % 2 == 0 else .24)
        w = n * .045
        px, py = np.cos(a + np.pi / 2) * w, np.sin(a + np.pi / 2) * w
        tip = (cx + np.cos(a) * r1, cy + np.sin(a) * r1)
        d.polygon([(cx + px, cy + py), tip, (cx - px, cy - py)], fill=(252, 244, 232))
    d.ellipse((cx - n * .07, cy - n * .07, cx + n * .07, cy + n * .07), fill=(252, 244, 232))
    return done(im)


def icon_codex():
    im = squircle(ICON, (58, 60, 76), (20, 21, 28)); d = ImageDraw.Draw(im); n = ICON * SS
    f = ImageFont.truetype(FONT_B, int(n * .34))
    d.text((n / 2, n / 2 + n * .01), "</>", font=f, fill="white", anchor="mm")
    return done(im)


def menu_extras(a, clock):
    """Wipe the extras (everything right of the app menus) and draw generic ones. Returns the x where they start."""
    x0, y1 = 1720, 64
    band = a[:y1, x0:].copy()
    lum = band.max(2).astype(np.int16)
    bg = cv2.morphologyEx(lum.astype(np.uint8), cv2.MORPH_OPEN, np.ones((45, 45), np.uint8)).astype(np.int16)
    mask = ((lum - bg) > 14).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    mask = cv2.dilate(mask, np.ones((7, 7), np.uint8))
    band = cv2.inpaint(np.ascontiguousarray(band), mask, 11, cv2.INPAINT_TELEA)
    band = cv2.GaussianBlur(band, (0, 0), 3) * (mask[:, :, None] > 0) + band * (mask[:, :, None] == 0)
    a[:y1, x0:] = band.astype(np.uint8)
    # glyphs, drawn at 4x then reduced (white, like the system's own)
    H = 64 * SS; lay = Image.new("RGBA", ((2940 - x0) * SS, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    W = (255, 255, 255, 235); f = ImageFont.truetype(FONT, 26 * SS)
    right = (2940 - 22 - x0) * SS
    tw = d.textlength(clock, font=f); d.text((right - tw, 32 * SS), clock, font=f, fill=W, anchor="lm")
    x = right - tw - 34 * SS                       # Control Centre: two toggles
    for k, (yy, knob) in enumerate(((23, 1), (41, 0))):
        d.rounded_rectangle((x - 30 * SS, (yy - 6) * SS, x, (yy + 6) * SS), radius=6 * SS, outline=W, width=int(2.2 * SS))
        kx = x - 6 * SS if knob else x - 24 * SS
        d.ellipse((kx - 4 * SS, (yy - 4) * SS, kx + 4 * SS, (yy + 4) * SS), fill=W)
    x -= 30 * SS + 30 * SS                         # Spotlight
    d.ellipse((x - 26 * SS, 19 * SS, x - 8 * SS, 37 * SS), outline=W, width=int(2.6 * SS))
    d.line([(x - 10 * SS, 35 * SS), (x - 1 * SS, 45 * SS)], fill=W, width=int(3 * SS))
    x -= 26 * SS + 30 * SS                         # Wi-Fi: a fan of three arcs and a dot
    cx, cy = x - 17 * SS, 44 * SS
    for r in (8, 16, 24):
        d.arc((cx - r * SS, cy - r * SS, cx + r * SS, cy + r * SS), 225, 315, fill=W, width=int(3.4 * SS)) if r > 8 else d.pieslice((cx - r * SS, cy - r * SS, cx + r * SS, cy + r * SS), 225, 315, fill=W)
    x -= 34 * SS + 30 * SS                         # battery (no percentage)
    bx1 = x; bx0 = bx1 - 46 * SS
    d.rounded_rectangle((bx0, 21 * SS, bx1 - 5 * SS, 43 * SS), radius=6 * SS, outline=(255, 255, 255, 150), width=int(2.2 * SS))
    d.rounded_rectangle((bx0 + 4 * SS, 25 * SS, bx0 + 4 * SS + 26 * SS, 39 * SS), radius=3 * SS, fill=W)
    d.rounded_rectangle((bx1 - 3 * SS, 28 * SS, bx1, 36 * SS), radius=2 * SS, fill=(255, 255, 255, 150))
    lay = lay.resize((2940 - x0, 64), Image.LANCZOS)
    im = Image.fromarray(a).convert("RGBA"); im.alpha_composite(lay, (x0, 0))
    a[:] = np.asarray(im.convert("RGB"))
    return x0 + bx0 // SS


def neutral(src, out, clock, flockmind=True, running=("finder", "safari", "claude", "codex", "flockmind")):
    a = np.asarray(Image.open(src).convert("RGB")).copy()
    o = c_orig = np.asarray(Image.open(P + "codex_base.png").convert("RGB")).copy()
    start = menu_extras(a, clock)
    # the wallpaper under the old Dock: each row interpolated between its two ends
    src_rows = a[DOCK_Y0:DOCK_Y1].copy()
    for y in range(DOCK_Y0, DOCK_Y1):
        l, r = src_rows[y - DOCK_Y0, 20:70].mean(0), src_rows[y - DOCK_Y0, 2880:2930].mean(0)
        a[y] = (l[None, :] * (1 - np.linspace(0, 1, 2940)[:, None]) + r[None, :] * np.linspace(0, 1, 2940)[:, None]).round().astype(np.uint8)
    cells = {"finder": 155, "safari": 1034.5, "settings": 924.5, "terminal": 2294.5, "flockmind": 2404.5, "trash": 2784}
    drawn = {"messages": icon_messages, "mail": icon_mail, "calendar": icon_calendar, "notes": icon_notes, "claude": icon_claude, "codex": icon_codex}
    apps = ["finder", "safari", "messages", "mail", "calendar", "notes", "terminal", "claude", "codex", "settings"] + (["flockmind"] if flockmind else [])
    n = len(apps) + 1
    width = 27 * 2 + n * ICON + (n - 1) * (PITCH - ICON) + SEP
    L = 1470 - width // 2; R = L + width
    # shelf: the plate's own end caps and a fill column, re-laid at the new width
    capL = o[DOCK_Y0:DOCK_Y1, 80:113]; capR = o[DOCK_Y0:DOCK_Y1, 2822:2862]; col = o[DOCK_Y0:DOCK_Y1, 208:209]
    a[DOCK_Y0:DOCK_Y1, L - 6:L + 27] = capL
    a[DOCK_Y0:DOCK_Y1, L + 27:R - 31] = np.repeat(col, R - 31 - (L + 27), 1)
    a[DOCK_Y0:DOCK_Y1, R - 31:R + 9] = capR
    dot = o[1882:1898, 147:164]
    im = Image.fromarray(a).convert("RGBA")
    xs = []
    x = L + 27
    for i, app in enumerate(apps + ["trash"]):
        if app == "trash":
            sx = x - (PITCH - ICON) + SEP // 2 + (PITCH - ICON) // 2      # the separator line
            im.paste(Image.fromarray(o[1782:1880, 2215:2219]), (sx - 2, 1782))
            x += SEP
        if app in cells:
            c0 = int(cells[app] - 52)
            im.paste(Image.fromarray(o[1770:1881, c0:c0 + 104]), (x + ICON // 2 - 52, 1770))
        else:
            ic = drawn[app]()
            im.alpha_composite(ic, (x, 1788))
        if app in running:
            im.paste(Image.fromarray(dot), (x + ICON // 2 - 8, 1882))
        xs.append((app, x + ICON // 2))
        x += PITCH
    im.convert("RGB").save(out)
    return start, xs


# the vlog's Codex shots (late morning), and the opening at night: before Flockmind is opened, then with it running
s1, _ = neutral(P + "codex_base.png", P + "codex_neutral.png", "10:24 AM")
neutral(P + "codex_base.png", P + "op_plate_a.png", "9:12 PM", flockmind=False, running=("finder", "safari", "claude", "codex"))
neutral(P + "codex_base.png", P + "op_plate_b.png", "9:12 PM", running=("finder", "safari", "claude", "codex", "settings", "flockmind"))
# the end of the party (rec2, the same Mac): a temporal median of its last seconds (the confetti moves, the desktop doesn't),
# kept as the reference the party cleaner compares against, and its neutral version
import subprocess
fr = []
for t in np.arange(61.6, 65.2, 0.3):
    q = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", W + "/../vlog_src/rec2.mov", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
    fr.append(np.frombuffer(q, np.uint8).reshape(1912, 2940, 3))
Image.fromarray(np.median(np.stack(fr), 0).astype(np.uint8)).save(P + "r2_tail_median.png")
neutral(P + "r2_tail_median.png", P + "party_neutral.png", "2:25 PM", running=("finder", "safari", "terminal", "claude", "codex", "flockmind"))
print("extras start at x", s1)
print("plates ok")
