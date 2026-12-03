"""Write the voiceover script from the cut (captions = VO lines, with their exact start times in the final video).
  python3 -I edit/gen_vo.py <work> <out.md> [timeline of the vlog-only cut]
The timeline (out/timeline.json) is the cut assemble.py made last; pass the other cut's timeline to get both time columns."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shots import END_LINE, OPENING, SHOTS  # noqa: E402

WORK, OUTMD = sys.argv[1], sys.argv[2]
TL = json.load(open(WORK + "/out/timeline.json"))
TL2 = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else None  # the vlog-only cut
SPOKEN = {  # how Ali says each caption (natural speech; the caption stays as written on screen)
    "my agent just flew over to get me": "My agent just flew over to get me.",
    "day 12 of building my habit app": "Day twelve of building my habit app.",
    "1 agent on it": "One agent on it…", "2 agents on it": "two…", "3 agents on it": "three…", "4 agents on it": "four agents on it.",
    "ok, six": "Okay, six.", "point at one to see what it's doing": "I point at one to see what it's doing.",
    "coffee while they cook": "Coffee while they cook.", "oh. codex needs me": "Oh. Codex needs me.", "and claude": "And Claude.",
    "tap. take me there.": "Tap. Take me there.", "approve it in codex": "Approve it in Codex.",
    "every finished task becomes an egg": "Every finished task becomes an egg.", "and here's what they did today": "And here's what they did today.",
    "plus a little game while i wait": "Plus a little game while I wait.", "people keep asking about the birds": "People keep asking about the birds.",
    "it's called flockmind": "It's called Flockmind.", "every chat gets a bird. pick a home": "Every chat gets a bird. Pick a home.",
    "i made it.": "I made it.", "and it throws a party": "And it throws a party.", "it's launching": "It's launching.",
    "Privacy & Security, Open Anyway. Just once.": "Privacy and Security, Open Anyway. Just once.",
}
lines = ["# Flockmind vlog: voiceover for Ali", "",
         "One story with the captions: each line starts exactly when its thing appears on screen. Casual, first person, a little dry.",
         "Read it over the cut (the times are in the final video). Leave the party (the last 10 s) almost silent; only \"It's launching.\" near its end.",
         "The captions say the same words and work on their own until the VO is recorded.",
         "The opening (the GitHub download, first ~11 s of the \"with opening\" cut) uses the film kit's own caption words; say them as written.",
         "If the 2.5 s Blender opening is ever added, add 2.5 s to every vlog time below.", "",
         "| Time, with opening (s) | Time, vlog only (s) | On screen at that moment | Say |" if TL2 else "| Time (s) | On screen at that moment | Say |",
         "|---|---|---|---|" if TL2 else "|---|---|---|"]


def when(tl, sid, a):
    return f"{tl['starts'][sid] + a:05.2f}" if tl and sid in tl["starts"] else "–"


last = None
for s in OPENING + SHOTS:
    if s["id"] not in TL["starts"]:
        continue
    for (a, b, text) in s.get("caps", []):
        if text == last:
            continue
        last = text
        lines.append(f"| {when(TL, s['id'], a)} | " + (f"{when(TL2, s['id'], a)} | " if TL2 else "") + f"{s['id'].split('_', 1)[1]} | {SPOKEN.get(text, text)} |")
endid = "bookend_end" if "bookend_end" in TL["starts"] else "s18_end"
last = END_LINE if "Flockmind" in END_LINE else f"Flockmind. {END_LINE.rstrip('.')}." if END_LINE else "Flockmind."
lines += [f"| {when(TL, endid, 1.0)} | " + (f"{when(TL2, endid, 1.0)} | " if TL2 else "") + f"\"Flockmind\" and the end line | {last} |", "",
          "The end line on screen is the film kit's download line, \"Get Flockmind on GitHub.\", as its own layer (transparent PNGs",
          "for it, \"Coming soon\" and \"Available now\" sit next to the video). Say it only in the cuts that show it.", "",
          "Delivery: about 150 words a minute, no hype voice. Pauses matter more than the words: let the birds do the work.",
          "Record dry (no music) at -18 to -12 dBFS peaks; it gets mixed under the music bed with ducking."]
open(OUTMD, "w").write("\n".join(lines) + "\n")
print("wrote", OUTMD)
