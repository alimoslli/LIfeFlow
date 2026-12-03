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
print("plates ok")
