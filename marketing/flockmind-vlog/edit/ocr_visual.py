"""Making-of: the privacy check, visualised. Sampled frames of the FINAL video with a green "clean" tick from the OCR report
(ocr_check.py), an amber "reviewed" mark for a frame whose hit was read and judged a false alarm, or a blue "approved" mark
for a frame whose only hits are words the owner approved (the opening's GitHub URL, "alimoslli").
  python3 -I edit/ocr_visual.py <video> <ocr_report.json> <out.png> [reviewed_t,...] [approved_pattern,...]"""
import io
import json
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

VIDEO, REPORT, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
REVIEWED = {round(float(x), 2) for x in sys.argv[4].split(",")} if len(sys.argv) > 4 and sys.argv[4] else set()
APPROVED = set(sys.argv[5].split(",")) if len(sys.argv) > 5 and sys.argv[5] else set()
R = json.load(open(REPORT))
F = lambda s, w="SemiBold": ImageFont.truetype(f"/usr/share/fonts/opentype/inter/Inter-{w}.otf", s)  # noqa: E731
BG, INK, DIM, OK, AMB, BLUE = (13, 15, 22), (236, 239, 246), (140, 148, 168), (60, 200, 110), (240, 180, 60), (90, 160, 255)
per = R["per_frame"]
appr = lambda p: bool(p["found"]) and set(p["found"]) <= APPROVED  # noqa: E731
pick = [per[round(i * (len(per) - 1) / 15)] for i in range(16)]
cols, tw, th = 8, 216, 384
im = Image.new("RGB", (cols * (tw + 16) + 16, 2 * (th + 70) + 150), BG); d = ImageDraw.Draw(im)
n_hit = sum(1 for p in per if p["found"])
n_rev = sum(1 for p in per if p["found"] and not appr(p) and round(p["t"], 2) in REVIEWED)
n_app = sum(1 for p in per if appr(p))
d.text((16, 24), f"Privacy check: {R['frames']} frames of the final video read by OCR, every {R['step']} s", font=F(34, "Bold"), fill=INK)
d.text((16, 72), f"{R['frames'] - n_hit} clean, {n_rev} flagged and checked by eye (false alarms)" + (f", {n_app} approved (the opening's GitHub URL)" if n_app else "")
       + f", {n_hit - n_rev - n_app} open", font=F(22, "Regular"), fill=DIM)
for i, p in enumerate(pick):
    x, y = 16 + (i % cols) * (tw + 16), 130 + (i // cols) * (th + 70)
    b = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(p["t"]), "-i", VIDEO, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True).stdout
    im.paste(Image.open(io.BytesIO(b)).convert("RGB").resize((tw, th)), (x, y))
    clean = not p["found"]; c = OK if clean else BLUE if appr(p) else AMB
    d.ellipse([x + tw - 44, y + 8, x + tw - 8, y + 44], fill=c)
    if clean:
        d.line([(x + tw - 36, y + 26), (x + tw - 29, y + 34), (x + tw - 16, y + 17)], fill=(255, 255, 255), width=4)
    else:
        d.text((x + tw - 26, y + 26), "!", font=F(24, "Bold"), fill=(20, 20, 20), anchor="mm")
    d.text((x, y + th + 10), f"{p['t']:05.2f} s  " + ("clean" if clean else "approved" if appr(p) else "reviewed"), font=F(20), fill=c)
im.save(OUT)
print("wrote", OUT)
