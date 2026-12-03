"""A 16:10 test card (1920x1200) for checking the screen's alignment: grid, corner labels, centre cross, circles and the
9:16 centre-crop guide (what the frame shows at the hand-over).   python3 blender/testcard.py <out.png>"""
import sys

import cv2
import numpy as np

W, H = 1920, 1200


def main(path):
    im = np.full((H, W, 3), (48, 40, 36), np.uint8)
    for x in range(0, W + 1, 80):
        cv2.line(im, (x, 0), (x, H), (90, 80, 72), 1, cv2.LINE_AA)
    for y in range(0, H + 1, 80):
        cv2.line(im, (0, y), (W, y), (90, 80, 72), 1, cv2.LINE_AA)
    bars = [(235, 235, 235), (0, 235, 235), (235, 235, 0), (0, 235, 0), (235, 0, 235), (0, 0, 235), (235, 0, 0)]
    bw = 900 // len(bars)
    for i, c in enumerate(bars):
        cv2.rectangle(im, (510 + i * bw, 860), (510 + (i + 1) * bw, 960), c, -1)
    cv2.circle(im, (W // 2, H // 2), 420, (230, 230, 230), 3, cv2.LINE_AA)
    cv2.circle(im, (W // 2, H // 2), 200, (230, 230, 230), 2, cv2.LINE_AA)
    cv2.line(im, (W // 2 - 60, H // 2), (W // 2 + 60, H // 2), (255, 255, 255), 3, cv2.LINE_AA)
    cv2.line(im, (W // 2, H // 2 - 60), (W // 2, H // 2 + 60), (255, 255, 255), 3, cv2.LINE_AA)
    # the 9:16 centre crop at full height
    cw = int(round(H * 9 / 16))
    x0 = (W - cw) // 2
    cv2.rectangle(im, (x0, 0), (x0 + cw, H - 1), (0, 200, 255), 4, cv2.LINE_AA)
    cv2.putText(im, "9:16 crop", (x0 + 14, 46), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (0, 200, 255), 2, cv2.LINE_AA)
    cv2.putText(im, "TEST CARD 16:10", (W // 2 - 300, H // 2 - 110), cv2.FONT_HERSHEY_DUPLEX, 2.0, (255, 255, 255), 3, cv2.LINE_AA)
    # corner markers: a filled triangle into each corner, labelled
    L = 150
    for (cx, cy), lab, (dx, dy) in [((0, 0), "TL", (1, 1)), ((W - 1, 0), "TR", (-1, 1)), ((W - 1, H - 1), "BR", (-1, -1)), ((0, H - 1), "BL", (1, -1))]:
        pts = np.array([(cx, cy), (cx + dx * L, cy), (cx, cy + dy * L)], np.int32)
        cv2.fillPoly(im, [pts], (60, 60, 255))
        tx = cx + dx * 40 - (0 if dx > 0 else 70)
        ty = cy + dy * 60 + (30 if dy > 0 else 0)
        cv2.putText(im, lab, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, 1.6, (255, 255, 255), 3, cv2.LINE_AA)
    cv2.rectangle(im, (0, 0), (W - 1, H - 1), (255, 255, 255), 6)
    cv2.imwrite(path, im)


if __name__ == "__main__":
    main(sys.argv[1])
