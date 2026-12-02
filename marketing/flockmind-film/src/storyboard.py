# Compose the storyboard: out/board/stills/fNNNNN.png (one per shot, drawn by src/board.js) + src/storyboard.json
#   -> <dir>/Flockmind - storyboard.png and .md
import json, sys, pathlib, textwrap
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parent.parent
DST = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'out')
VIDEO = sys.argv[2] if len(sys.argv) > 2 else None  # take each still from the film at the shot's key time
import subprocess, tempfile
SB = json.loads((ROOT / 'src/storyboard.json').read_text())
F = lambda w, s: ImageFont.truetype(f'/usr/share/fonts/opentype/inter/Inter-{w}.otf', s)
COLS, CW, SW, SH, TH = 5, 420, 360, 640, 400
rows = (len(SB['shots']) + COLS - 1) // COLS
img = Image.new('RGB', (COLS * CW + 60, 200 + rows * (SH + TH + 30)), '#0b0d18')
d = ImageDraw.Draw(img)
d.text((40, 40), SB['title'], font=F('Bold', 52), fill='#eef0ff')
d.text((40, 112), SB['format'] + '   ·   SEES / LEARNS / HEARS (VO in quotes)', font=F('Medium', 26), fill='#9aa3c7')
def para(x, y, label, text, col, w=46, size=18):
    if not text: return y
    d.text((x, y), label, font=F('Bold', 15), fill='#7f89b8'); y += 20
    for line in textwrap.wrap(text, w):
        d.text((x, y), line, font=F('Medium', size), fill=col); y += size + 5
    return y + 6
for i, s in enumerate(SB['shots']):
    cx, cy = 40 + (i % COLS) * CW, 200 + (i // COLS) * (SH + TH + 30)
    if VIDEO:
        tmp = pathlib.Path(tempfile.gettempdir()) / f'sb{i}.png'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(s['key']), '-i', VIDEO, '-frames:v', '1', str(tmp)], check=True)
        st = Image.open(tmp).resize((SW, SH), Image.LANCZOS)
    else: st = Image.open(ROOT / f'out/board/stills/f{i:05d}.png').resize((SW, SH), Image.LANCZOS)
    img.paste(st, (cx, cy))
    d.rounded_rectangle((cx, cy, cx + SW, cy + SH), 14, outline='#2b3150', width=2)
    d.text((cx, cy + SH + 10), f"{s['n']}  ·  {s['t']} s", font=F('Bold', 22), fill='#ffffff')
    y = cy + SH + 44
    y = para(cx, y, 'SEES', s['sees'], '#d6dbf0')
    y = para(cx, y, 'LEARNS', s['learns'], '#b9c2e8')
    y = para(cx, y, 'HEARS', (f"“{s['vo']}”  " if s['vo'] else '') + s['sound'], '#ffd58a')
img.save(DST / 'Flockmind - storyboard.png', optimize=True)
md = [f"# {SB['title']}", '', SB['format'] + '.', '', 'One still per shot (drawn by the film engine with the app\'s own sprites; brief pictures where marked). Sources for every app behaviour: TRUTH.md.', '',
      '| # | Time (s) | Sees | Learns | Hears (VO in quotes) |', '|---|---|---|---|---|']
for s in SB['shots']:
    hears = (f"“{s['vo']}” " if s['vo'] else '') + s['sound']
    md.append(f"| {s['n']} | {s['t']} | {s['sees']} | {s['learns']} | {hears} |")
if SB.get('cut_for_pace'): md += ['', '**Cut for pace:** ' + SB['cut_for_pace']]
md += ['', '## Voiceover (for Ali; full script with timings in "Flockmind - voiceover script.md")', '']
for s in SB['shots']:
    if s['vo']: md.append(f"- **{s['t']} s** — {s['vo']}")
(DST / 'Flockmind - storyboard.md').write_text('\n'.join(md) + '\n')
print('ok', img.size)
