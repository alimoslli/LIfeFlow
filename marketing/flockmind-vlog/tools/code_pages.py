"""Syntax-highlighted 'screenshots' of the bookends' Python, 1080 px wide, for the making-of.
  python3 tools/code_pages.py <out_dir>"""
import ast
import io
import os
import sys

from PIL import Image, ImageDraw, ImageFont
from pygments import highlight
from pygments.formatters import ImageFormatter
from pygments.lexers import PythonLexer

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.dirname(HERE), "blender")
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
PAGES = [
    ("bookends.py", ["Rig", "key_camera"], "the camera: glide in, dive, hand over"),
    ("env.py", ["screen_material", "screen_corners_world"], "the screen: a matte for the chroma key"),
    ("bookends.py", ["screen_frame", "bezier", "fill_distance", "corners_px"], "screen geometry and corner pins for the edit"),
]


def segment(path, names):
    src = open(path).read()
    tree = ast.parse(src)
    lines = src.splitlines()
    out = []
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.ClassDef)) and node.name in names:
            start = node.lineno - 1 - len(node.decorator_list)
            out.append("\n".join(lines[start:node.end_lineno]))
    return "\n\n\n".join(out), tree


def page(code, title, fname, n, total):
    png = highlight(code, PythonLexer(), ImageFormatter(style="monokai", font_name=FONT, font_size=22, line_numbers=False,
                                                         image_pad=28, line_pad=5))
    im = Image.open(io.BytesIO(png)).convert("RGB")
    W = 1080
    if im.width > W - 40:
        im = im.resize((W - 40, int(im.height * (W - 40) / im.width)), Image.LANCZOS)
    bar = 96
    canvas = Image.new("RGB", (W, im.height + bar + 40), (24, 25, 22))
    d = ImageDraw.Draw(canvas)
    for i, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        d.ellipse((28 + i * 30, 26, 46 + i * 30, 44), fill=c)
    f1 = ImageFont.truetype(FONT, 24)
    f2 = ImageFont.truetype(FONT, 20)
    d.text((132, 22), f"blender/{fname}", fill=(230, 230, 220), font=f1)
    d.text((28, 60), f"# {title}   ({n}/{total})", fill=(150, 150, 140), font=f2)
    canvas.paste(im, (20, bar))
    return canvas


def main(out):
    os.makedirs(out, exist_ok=True)
    for i, (fname, names, title) in enumerate(PAGES, start=1):
        code, _ = segment(os.path.join(SRC, fname), names)
        im = page(code, title, fname, i, len(PAGES))
        p = os.path.join(out, f"code_{i:02d}.png")
        im.save(p)
        print(p, im.size)


if __name__ == "__main__":
    main(sys.argv[1])
