"""Contact sheet: python3 tools/sheet.py out.png h img1 img2 ... (each scaled to height h, side by side)."""
import sys
import cv2
import numpy as np
out, h = sys.argv[1], int(sys.argv[2])
ims = []
for p in sys.argv[3:]:
    im = cv2.imread(p, cv2.IMREAD_COLOR)
    if im is None:
        continue
    ims.append(cv2.resize(im, (int(im.shape[1] * h / im.shape[0]), h), interpolation=cv2.INTER_AREA))
    ims.append(np.zeros((h, 6, 3), np.uint8))
cv2.imwrite(out, np.hstack(ims[:-1]))
