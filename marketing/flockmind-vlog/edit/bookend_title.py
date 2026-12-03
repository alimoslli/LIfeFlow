"""The end title: "Flockmind", and the end line (END_LINE in shots.py) as a separate layer. The wordmark never moves, so a
line can be added or swapped later without touching anything else.
  python3 -I edit/bookend_title.py <outdir>   writes one transparent 1080x1920 PNG per END_LINE_OPTIONS line"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shots import END_LINE, END_LINE_OPTIONS  # noqa: E402

OW, OH = 1080, 1920
F1 = "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf"
F2 = "/usr/share/fonts/opentype/inter/Inter-Medium.otf"


def _layer(parts):
    im = Image.new("RGBA", (OW, OH), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for (txt, path, size, y, col) in parts:
        if txt:
            f = ImageFont.truetype(path, size); w = d.textlength(txt, font=f); d.text(((OW - w) / 2, y), txt, font=f, fill=col)
    return Image.alpha_composite(im.filter(ImageFilter.GaussianBlur(22)), im)


def wordmark_layer():
    return _layer([("Flockmind", F1, 150, 330, (255, 255, 255, 255))])


def line_layer(text):
    return _layer([(text, F2, 54, 520, (210, 216, 235, 255))])


def title_layer(line=END_LINE):
    return Image.alpha_composite(wordmark_layer(), line_layer(line)) if line else wordmark_layer()


if __name__ == "__main__":
    out = sys.argv[1]
    for t in END_LINE_OPTIONS:
        line_layer(t).save(os.path.join(out, f"Flockmind - vlog end line ({t.rstrip('.')}).png"))
    print("end-line layers in", out)
