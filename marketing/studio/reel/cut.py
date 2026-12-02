#!/usr/bin/env python3
"""Turn a short cut list into a Reel edit file, with dead air removed and captions from the real words.

    python3 reel/cut.py <project> <plan.json>

plan.json:
{
  "id": "tyler-street-1",
  "hook": {"text": "WHAT'S YOUR SPENDING WEAKNESS?", "gold": "WEAKNESS?", "until": 2.6},
  "picks": [ {"clip": "img-1921", "from": 3.2, "to": 9.8, "zoom": 1.1}, ... ],
  "tighten": 0.4,              // cut out pauses longer than this (seconds) inside a pick; 0 = keep every pause
  "keywords": ["rent", "broke"],
  "fix": {"light flow": "LifeFlow"},   // caption corrections (always check captions against the audio)
  "overlays": [...], "tags": [...], "music": {...}, "outro": {"line": "...", "gold": "..."}
}
Times in overlays/tags are on the finished edit's timeline; run once, read the printed timeline, then place them.
Writes public/reel/<project>/<id>.edit.json and prints the cut timeline with what is said in each piece.
"""
import json, re, sys
from pathlib import Path

STUDIO = Path(__file__).resolve().parent.parent
PAD = 0.12  # keep this much air around words at a jump cut
YUNET = STUDIO / "critic/models/face_detection_yunet_2023mar.onnx"


def face_of(path, cache={}):
    """Median face centre over a few frames (source pixels), so the reel can frame on the speaker. None if no face."""
    if path in cache or not YUNET.exists():
        return cache.get(path)
    import cv2, numpy as np

    cap = cv2.VideoCapture(str(path))
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
    pts = []
    for i in range(8):
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(n * (i + 0.5) / 8))
        ok, im = cap.read()
        if not ok:
            continue
        d = cv2.FaceDetectorYN.create(str(YUNET), "", (im.shape[1], im.shape[0]), 0.8)
        faces = d.detect(im)[1]
        if faces is not None:
            x, y, w, h = max(faces, key=lambda r: r[2] * r[3])[:4]
            pts.append((x + w / 2, y + h / 2))
    cache[path] = [round(float(v)) for v in np.median(pts, axis=0)] if pts else None
    return cache[path]


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    proj = sys.argv[1]
    plan = json.loads(Path(sys.argv[2]).read_text())
    pdir = STUDIO / "reel/projects" / proj
    clips = json.loads((pdir / "clips.json").read_text())
    tighten = plan.get("tighten", 0.4)
    cuts, words, t = [], [], 0.0
    for pk in plan["picks"]:
        c = clips[pk["clip"]]
        ws = [w for w in json.loads((pdir / f"{pk['clip']}.words.json").read_text()) if w["s"] >= pk["from"] - 0.05 and w["e"] <= pk["to"] + 0.05]
        # split the pick at long pauses: each piece runs from just before its first word to just after its last
        pieces, cur = [], [pk["from"], None]
        if tighten and ws:
            for a, b in zip(ws, ws[1:]):
                if b["s"] - a["e"] > tighten:
                    pieces.append((cur[0], a["e"] + PAD))
                    cur = [b["s"] - PAD, None]
        pieces.append((cur[0], pk["to"]))
        for s, e in pieces:
            s, e = max(s, pk["from"]), min(e, pk["to"])
            if e - s < 0.2:
                continue
            face = face_of(STUDIO / "public" / c["file"]) if pk.get("frame", "face") == "face" else None
            cuts.append({"file": c["file"], "from": round(s, 3), "to": round(e, 3), **({"fx": face[0], "fy": face[1]} if face else {}), **{k: pk[k] for k in ("zoom", "zoomTo", "y", "gain") if k in pk}})
            said = []
            for w in ws:
                if w["s"] >= s - 0.01 and w["e"] <= e + 0.01:
                    words.append({"w": w["w"], "s": round(t + w["s"] - s, 3), "e": round(t + w["e"] - s, 3)})
                    said.append(w["w"])
            print(f"{t:6.2f}-{t + e - s:6.2f}  {pk['clip']} {s:.2f}-{e:.2f} face={face}  {' '.join(said)}")
            t += e - s
    # caption corrections, matched across word boundaries
    for wrong, right in plan.get("fix", {}).items():
        n = len(wrong.split())
        i = 0
        while i <= len(words) - n:
            span = " ".join(re.sub(r"[^\w' ]", "", w["w"]).lower() for w in words[i : i + n])
            if span == wrong.lower():
                # keep only the closing punctuation of the last word ("-telling," keeps ",")
                m = re.search(r"[.,?!]+$", words[i + n - 1]["w"])
                tail = m.group(0) if m else ""
                words[i : i + n] = [{"w": right + tail, "s": words[i]["s"], "e": words[i + n - 1]["e"]}]
            i += 1
    edit = {"id": plan["id"], "cuts": cuts, "words": words, **{k: plan[k] for k in ("hook", "keywords", "overlays", "tags", "sfx", "music", "outro", "stickers", "kicks", "captionStyle", "captionsFrom") if k in plan}}
    if "outro" not in plan:
        edit["outro"] = {"line": "Your whole life on one screen.", "gold": "screen."}
    out = STUDIO / "public/reel" / proj / f"{plan['id']}.edit.json"
    out.write_text(json.dumps(edit, indent=1))
    print(f"\n{t:.2f}s of footage in {len(cuts)} cuts (+ outro) -> {out.relative_to(STUDIO)}")


if __name__ == "__main__":
    main()
