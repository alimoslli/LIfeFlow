"""Step 1: from an original TV photo, find the screen quad, the caption/icon overlay masks and a camera pose.

  python3 prep.py <photo.jpg> <outdir> [--f 1400] [--tv 1.43]

Writes <outdir>/prep.json (quad TL,TR,BR,BL, camera pose), screen.png (the screen unwarped to 16:9, emission texture),
overlay.png (alpha of caption text + app icon, from the same logic as clean.py).
"""
import argparse
import json
import os

import cv2
import numpy as np


def find_quad(g):
    _, m = cv2.threshold(g, 40, 255, cv2.THRESH_BINARY)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    hull = cv2.convexHull(max(cs, key=cv2.contourArea))
    q = cv2.approxPolyDP(hull, 0.01 * cv2.arcLength(hull, True), True).reshape(-1, 2).astype(np.float64)
    assert len(q) == 4, q
    s, d = q.sum(1), q[:, 0] - q[:, 1]
    return np.array([q[np.argmin(s)], q[np.argmax(d)], q[np.argmax(s)], q[np.argmin(d)]])  # TL TR BR BL


def overlay_alpha(im8, quad):
    H, W = im8.shape[:2]
    g = cv2.cvtColor(im8, cv2.COLOR_BGR2GRAY)
    tv = np.zeros((H, W), np.uint8)
    cv2.fillPoly(tv, [quad.astype(np.int32)], 255)
    tv = cv2.dilate(tv, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    hsv = cv2.cvtColor(im8, cv2.COLOR_BGR2HSV)
    lum = g.astype(np.float32)
    textA = np.clip((lum - 55) / 60, 0, 1)
    bright = ((lum > 120) & (tv == 0)).astype(np.uint8)
    n2, lab2, st2, _ = cv2.connectedComponentsWithStats(bright)
    big = np.isin(lab2, [i for i in range(1, n2) if st2[i][4] >= 60]).astype(np.uint8)
    textA *= cv2.dilate(big, np.ones((9, 9), np.uint8)).astype(np.float32)
    icon = ((hsv[..., 1] > 60) & (hsv[..., 2] > 40)).astype(np.uint8) * 255
    icon[tv > 0] = 0
    icon = cv2.dilate(icon, np.ones((9, 9), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(icon)
    iconA = np.zeros((H, W), np.float32)
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if a > 2000 and 0.8 < w / h < 1.25:
            r = int(w * 0.22)
            mk = np.zeros((H, W), np.uint8)
            cv2.rectangle(mk, (x + r, y), (x + w - r, y + h), 255, -1)
            cv2.rectangle(mk, (x, y + r), (x + w, y + h - r), 255, -1)
            for cx, cy in ((x + r, y + r), (x + w - r, y + r), (x + r, y + h - r), (x + w - r, y + h - r)):
                cv2.circle(mk, (cx, cy), r, 255, -1)
            iconA = np.maximum(iconA, cv2.GaussianBlur(mk.astype(np.float32) / 255, (0, 0), 1.2))
    return np.maximum(textA, iconA)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("photo")
    p.add_argument("out")
    p.add_argument("--f", type=float, default=1400.0, help="focal length in pixels (iPhone 1x main camera at 1080x1920 is about 1400)")
    p.add_argument("--tv", type=float, default=1.43, help="screen width in metres (65 inch)")
    a = p.parse_args()
    os.makedirs(a.out, exist_ok=True)
    im8 = cv2.imread(a.photo)
    H, W = im8.shape[:2]
    quad = find_quad(cv2.cvtColor(im8, cv2.COLOR_BGR2GRAY))
    # the screen unwarped to 16:9, slightly inset so no bezel pixels get in: drives the screen's emission (its light spill)
    tw, th = 1280, 720
    inset = 6
    dst = np.float32([[-inset, -inset], [tw + inset, -inset], [tw + inset, th + inset], [-inset, th + inset]])
    Hs = cv2.getPerspectiveTransform(quad.astype(np.float32), dst)
    cv2.imwrite(os.path.join(a.out, "screen.png"), cv2.warpPerspective(im8, Hs, (tw, th), flags=cv2.INTER_AREA))
    al = overlay_alpha(im8, quad)
    cv2.imwrite(os.path.join(a.out, "overlay.png"), np.clip(al * 255, 0, 255).astype(np.uint8))
    # camera pose from the screen rectangle (object frame: x right, y up, origin at screen centre)
    sw, sh = a.tv, a.tv * 9 / 16
    obj = np.array([[-sw / 2, sh / 2, 0], [sw / 2, sh / 2, 0], [sw / 2, -sh / 2, 0], [-sw / 2, -sh / 2, 0]], np.float64)
    K = np.array([[a.f, 0, W / 2], [0, a.f, H / 2], [0, 0, 1]])
    ok, rvec, tvec = cv2.solvePnP(obj, quad, K, None, flags=cv2.SOLVEPNP_IPPE)
    R, _ = cv2.Rodrigues(rvec)
    proj, _ = cv2.projectPoints(obj, rvec, tvec, K, None)
    err = np.abs(proj.reshape(-1, 2) - quad).max()
    json.dump(
        {"W": W, "H": H, "f": a.f, "tv_w": sw, "tv_h": sh, "quad": quad.tolist(), "R": R.tolist(), "t": tvec.ravel().tolist(), "reproj_px": float(err)},
        open(os.path.join(a.out, "prep.json"), "w"),
        indent=1,
    )
    print("quad", quad.tolist(), "reproj err px", round(err, 2), "dist m", round(float(np.linalg.norm(tvec)), 2))


if __name__ == "__main__":
    main()
