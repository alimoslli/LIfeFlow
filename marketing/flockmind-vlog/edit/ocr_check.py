"""Privacy check: OCR sampled frames of the FINAL video and look for any real name or word from Ali's screen.
  "perch" counts only as a name: the app's own welcome copy says "working birds sit on the perch" (a plain noun).
  python3 -I edit/ocr_check.py <video> <report.json> [step_s]"""
import json
import os
import re
import subprocess
import sys

from multiprocessing import Pool

import numpy as np
import pytesseract
from PIL import Image, ImageOps

VIDEO, REPORT = sys.argv[1], sys.argv[2]
STEP = float(sys.argv[3]) if len(sys.argv) > 3 else 0.25
# Words from the real recordings stay out of the repo: one regex per line in a private file (never committed).
PRIVATE = os.environ.get("OCR_PRIVATE_WORDS", os.path.expanduser("~/.flockmind-private-words.txt"))
BANNED = ["lifeflow", "lfe", r"\blf\b", "marketing", r"\bcoo\b", r"(?<!the )\bperch\b", "flockagents", "flock agents", "resume", "résumé", "tyler", "gucci", "screenshot 2026", "screen recording 2026"]
if os.path.exists(PRIVATE):
    BANNED += [w.strip() for w in open(PRIVATE) if w.strip()]
else:
    sys.exit(f"missing private word list: {PRIVATE}")
dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", VIDEO], capture_output=True, text=True).stdout)
p = subprocess.run(["ffmpeg", "-v", "error", "-i", VIDEO, "-vf", f"fps={1 / STEP}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True)
fr = np.frombuffer(p.stdout, np.uint8).reshape(-1, 1920, 1080, 3)


def read(i):
    im = Image.fromarray(fr[i]).resize((2160, 3840))
    words = [pytesseract.image_to_string(v, config="--psm 11") for v in (ImageOps.grayscale(im), ImageOps.invert(ImageOps.grayscale(im)))]
    return " ".join(words).lower()


os.environ["OMP_THREAD_LIMIT"] = "1"  # one tesseract thread per worker; the workers use the cores
with Pool(os.cpu_count()) as pool:
    all_txt = pool.map(read, range(len(fr)))
hits, texts = [], []
for i, txt in enumerate(all_txt):
    t = i * STEP
    found = sorted({b for b in BANNED if re.search(b, txt)})
    texts.append({"t": round(t, 2), "found": found})
    if found:
        hits.append({"t": round(t, 2), "found": found, "text": re.sub(r"\s+", " ", txt)[:600]})
json.dump({"video": VIDEO, "frames": len(fr), "step": STEP, "hits": hits, "per_frame": texts}, open(REPORT, "w"), indent=1)
print(f"{len(fr)} frames checked, {len(hits)} with a banned word")
for h in hits:
    print(h["t"], h["found"])
