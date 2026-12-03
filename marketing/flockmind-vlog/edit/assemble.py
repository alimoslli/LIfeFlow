"""Join the bookends and the shots, build the sound to the cut, loudness-normalise to -14 LUFS and mux.
  python3 -I edit/assemble.py <work> <output.mp4>
  Without the opening: 3D dive (screen = the vlog's first frame) -> the vlog -> 3D ending.
  FLOCKMIND_OPENING=1: 3D dive (screen = the Flockmind website, out/bookend_open_gh.mp4) -> the setup on that screen
  (shots.OPENING) -> the vlog -> 3D ending. The opening is its own segment: nothing in the vlog depends on it."""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shots import OPENING, SHOTS  # noqa: E402

WORK, OUTFILE = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
O = WORK + "/out"
B1 = O + "/bookend_end.mp4"


def dur(p):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True).stdout)


HAVE_END = os.path.exists(B1)
SH = [s for s in SHOTS if not (s.get("fallback_end") and HAVE_END)]
WITH_OPENING = os.environ.get("FLOCKMIND_OPENING") == "1"
OP = OPENING if WITH_OPENING else []
B0 = O + ("/bookend_open_gh.mp4" if WITH_OPENING else "/bookend_open.mp4")
parts = ([B0] if os.path.exists(B0) else []) + [f"{O}/shots/{s['id']}.mp4" for s in OP] + [f"{O}/shots/{s['id']}.mp4" for s in SH] + ([B1] if HAVE_END else [])
starts, t = {}, 0.0
for p in parts:
    starts[os.path.basename(p)[:-4]] = t; t += dur(p)
TOTAL = t
st = lambda k: starts[k]  # noqa: E731
b0_end = dur(B0) if os.path.exists(B0) else 0.0
op_end = st(OP[-1]["id"]) + dur(f"{O}/shots/{OP[-1]['id']}.mp4") if OP else b0_end


def src_cues(shots, kind, src_times):
    """Cues at source times, placed where each lands in the cut (through the shot's map)."""
    out = []
    for s in shots:
        (a0, s0), (a1, s1) = s["map"][0], s["map"][-1]
        out += [[st(s["id"]) + a0 + (x - s0) * (a1 - a0) / (s1 - s0), kind] for x in src_times if s0 <= x < s1]
    return out


PARTY = next(s["dur"] for s in SHOTS if s["id"] == "s17_party")
sec = {
    "intro": [0, b0_end], "opening": [b0_end, op_end], "hook": [st("s01_hook"), st("s02_day")], "build": [st("s02_day"), st("s07_needs")],
    "needs": [st("s07_needs"), st("s11_eggs")], "eggs": [st("s11_eggs"), st("s14_murm")], "turn": [st("s14_murm"), st("s15a_name")],
    "reveal": [st("s15a_name"), st("s17_party")], "party": [st("s17_party"), st("s17_party") + PARTY], "outro": [st("s17_party") + PARTY, TOTAL],
}
cues = [[st("s01_hook") + 0.15, "chirp"], [st("s07_needs") + 0.3, "chirp"], [st("s08_two") + 0.1, "chirp"],
        [st("s09_tap") + 0.7, "click"], [st("s09_tap") + 2.4, "click"], [st("s10a_slide") + 0.02, "whoosh"], [st("s10b_approve") + 1.21, "click"],
        *[[st("s11_eggs") + x, "plop"] for x in (1.155, 1.435, 1.785, 3.325)], [st("s12_list") + 0.4, "click"], [st("s16_made") + 2.5, "click"],
        # the count: a chirp as each new chat's bird appears (0.15 s into each beat; the 5th and 6th as the perch grows)
        *[[st(k) + 0.15, "chirp"] for k in ("s03a_start", "s03b_start", "s03c_start", "s03d_start")], [st("s04_more") + 1.14, "chirp"], [st("s04_more") + 1.38, "chirp"],
        [st("s05_helpers") + 0.25, "plop"],
        # the opening's clicks (source times in opening/scene.js): Download for Mac, open the zip, Done, Open Anyway, the welcome's buttons
        *src_cues(OP, "click", (1.15, 2.62, 2.72, 5.45, 6.75, 8.45, 8.85, 9.45, 9.95, 10.4, 10.82))]
tl = {"total": TOTAL, "sections": sec, "cues": cues, "starts": starts}
json.dump(tl, open(O + "/timeline.json", "w"), indent=1)
with open(O + "/concat.txt", "w") as f:
    f.write("\n".join(f"file '{p}'" for p in parts))
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", O + "/concat.txt", "-c", "copy", O + "/video.mp4"], check=True)
subprocess.run([sys.executable, "-I", HERE + "/audio.py", WORK, O + "/timeline.json"], check=True)
m = subprocess.run(["ffmpeg", "-hide_banner", "-i", O + "/mix.wav", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
d = json.loads(m[m.rindex("{"):m.rindex("}") + 1])
af = f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={d['input_i']}:measured_TP={d['input_tp']}:measured_LRA={d['input_lra']}:measured_thresh={d['input_thresh']}:offset={d['target_offset']}:linear=true"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", O + "/mix.wav", "-af", af, "-ar", "48000", O + "/final.wav"], check=True)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", O + "/video.mp4", "-i", O + "/final.wav", "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", "16",
                "-pix_fmt", "yuv420p", "-profile:v", "high", "-r", "30", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "-shortest", OUTFILE], check=True)
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", OUTFILE, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
print("\n".join(l for l in r.splitlines()[-14:] if "I:" in l or "Peak:" in l))
print("total", round(TOTAL, 2), "->", OUTFILE)
