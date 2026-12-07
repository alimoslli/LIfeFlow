# writes the page colour under each real render (its bottom-left pixel) into manifest.json
import json, sys
from PIL import Image
D = "/tmp/claude-0/s/952659258577/scratchpad/real"
m = json.load(open(f"{D}/manifest.json"))
for k, v in m.items():
    im = Image.open(f"{D}/r-{k}.png").convert("RGB")
    v["bg"] = "#%02x%02x%02x" % im.getpixel((2, im.height - 1))
json.dump(m, open(f"{D}/manifest.json", "w"), indent=1)
print({k: v["bg"] for k, v in m.items()})
