#!/usr/bin/env python3
"""LifeFlow video critic (free, local part).

Watches a finished cut frame by frame and reports what a viewer would notice, with timestamps, against the quality bar
in the Marketing Operating Plan (section 7). It complements scripts/qc.mjs (format, loudness, black and frozen frames).

usage: critic.py <video.mp4> [--captions captions.json] [--expect "phrase|phrase"] [--allow "word|word"]
                 [--app "capture.mp4|capture.mp4"] [--quiet "start-end|start-end"] [--out DIR]

  captions.json  [{"who": "Leana", "text": "...", "s": 3.1, "e": 4.9}, ...] in seconds of the final video
  --expect       phrases that must be readable at phone size (e.g. the app's heads-up text)
  --allow        extra words that may appear on screen (captions and expected phrases are allowed automatically)
  --app          real app captures shown in the video: every word they contain is expected on screen
  --quiet        time ranges where a planned overlay or cut makes a big frame change (not a glitch)

Checks:
  1. shots       cuts found from colour changes
  2. faces       the same people look the same across shots (face embeddings, OpenCV YuNet + SFace)
  3. stability   flicker and sudden warps inside a shot (brightness jumps, frame-difference spikes)
  4. sharpness   soft shots compared with the rest of the video
  5. text        everything readable on screen over time; expected phrases readable at phone size; possible
                 plates or stray text that nobody put there
  6. hook        is there something to read and something moving in the first second
  7. speech      every caption sits on real speech, and no speech is left without a caption
Writes report.md, report.json and flags.jpg (a sheet of every flagged frame) to --out.
"""
import json
import os
import re
import subprocess
import sys
from collections import defaultdict

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, "models")


def args_of(argv):
    o = {"--captions": None, "--expect": "", "--allow": "", "--out": None, "--app": "", "--quiet": ""}
    pos = []
    i = 0
    while i < len(argv):
        if argv[i] in o:
            o[argv[i]] = argv[i + 1]
            i += 2
        else:
            pos.append(argv[i])
            i += 1
    return pos[0], o


def read_frames(path, step=1):
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    frames = []
    n = 0
    while True:
        ok, f = cap.read()
        if not ok:
            break
        if n % step == 0:
            frames.append((n / fps, f))
        n += 1
    return frames, fps, n


def fmt(t):
    return f"{t:5.2f}s"


# 1. shots ------------------------------------------------------------------------------------------------------------
def find_shots(frames):
    cuts = [0.0]
    prev = None
    for t, f in frames:
        hsv = cv2.cvtColor(cv2.resize(f, (160, 284)), cv2.COLOR_BGR2HSV)
        h = cv2.calcHist([hsv], [0, 1], None, [32, 32], [0, 180, 0, 256])
        cv2.normalize(h, h)
        if prev is not None and cv2.compareHist(prev, h, cv2.HISTCMP_CORREL) < 0.45 and t - cuts[-1] > 0.4:
            cuts.append(t)
        prev = h
    return cuts


def shot_of(t, cuts):
    k = 0
    for i, c in enumerate(cuts):
        if t >= c:
            k = i
    return k


# 2. faces ------------------------------------------------------------------------------------------------------------
def faces(frames, fps, cuts):
    det = cv2.FaceDetectorYN.create(os.path.join(MODELS, "face_detection_yunet_2023mar.onnx"), "", (320, 320), 0.85, 0.3, 5000)
    rec = cv2.FaceRecognizerSF.create(os.path.join(MODELS, "face_recognition_sface_2021dec.onnx"), "")
    people = []  # {"emb": mean embedding, "hits": [(t, shot, score)]}
    every = max(1, int(round(fps / 3)))
    for i, (t, f) in enumerate(frames):
        if i % every:
            continue
        h, w = f.shape[:2]
        det.setInputSize((w, h))
        _, found = det.detect(f)
        if found is None:
            continue
        for row in found:
            if row[3] < 70:  # face smaller than 70 px tall: too small to judge
                continue
            emb = rec.feature(rec.alignCrop(f, row)).flatten()
            emb = emb / (np.linalg.norm(emb) + 1e-9)
            best, bi = -1, -1
            for j, p in enumerate(people):
                s = float(np.dot(emb, p["emb"] / (np.linalg.norm(p["emb"]) + 1e-9)))
                if s > best:
                    best, bi = s, j
            if best >= 0.36:
                people[bi]["emb"] = people[bi]["emb"] + emb
                people[bi]["hits"].append((t, shot_of(t, cuts), best))
            else:
                people.append({"emb": emb.copy(), "hits": [(t, shot_of(t, cuts), 1.0)]})
    out = []
    for k, p in enumerate(sorted(people, key=lambda p: -len(p["hits"]))):
        shots = sorted({s for _, s, _ in p["hits"]})
        sims = [s for _, _, s in p["hits"][1:]]
        out.append({"person": k + 1, "seen": len(p["hits"]), "shots": [s + 1 for s in shots], "first": p["hits"][0][0], "last": p["hits"][-1][0], "match_min": round(min(sims), 2) if sims else None, "match_avg": round(float(np.mean(sims)), 2) if sims else None})
    return out


# 3 + 4. stability and sharpness --------------------------------------------------------------------------------------
def stability(frames, cuts, quiet=()):
    flags = []
    per_shot = defaultdict(list)
    lum, diff, sharp = [], [], []
    prev = None
    for t, f in frames:
        g = cv2.cvtColor(cv2.resize(f, (270, 480)), cv2.COLOR_BGR2GRAY)
        lum.append((t, float(g.mean())))
        sharp.append((t, float(cv2.Laplacian(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), cv2.CV_64F).var())))
        if prev is not None:
            pts = cv2.goodFeaturesToTrack(prev, 300, 0.01, 6)
            base = prev
            if pts is not None and len(pts) >= 12:
                nxt, st, _ = cv2.calcOpticalFlowPyrLK(prev, g, pts, None)
                ok = st.flatten() == 1
                if ok.sum() >= 12:
                    M, _ = cv2.estimateAffinePartial2D(pts[ok], nxt[ok])
                    if M is not None:
                        base = cv2.warpAffine(prev, M, (g.shape[1], g.shape[0]), borderMode=cv2.BORDER_REPLICATE)
            diff.append((t, float(np.abs(g.astype(np.int16) - base.astype(np.int16))[8:-8, 8:-8].mean())))
        prev = g
    near_cut = lambda t: any(abs(t - c) < 0.15 for c in cuts[1:]) or any(a <= t <= b for a, b in quiet)
    # flicker: a brightness jump that comes straight back
    for i in range(1, len(lum) - 1):
        t, l0 = lum[i]
        a, b = lum[i - 1][1], lum[i + 1][1]
        if not near_cut(t) and abs(l0 - a) > 12 and abs(l0 - b) > 12 and abs(a - b) < 6:
            flags.append({"t": t, "kind": "flicker", "note": f"brightness jumps {l0 - a:+.0f} then back"})
    # sudden change: a frame difference far above that shot's normal motion
    for t, d in diff:
        per_shot[shot_of(t, cuts)].append(d)
    for t, d in diff:
        if near_cut(t):
            continue
        ds = per_shot[shot_of(t, cuts)]
        med = float(np.median(ds)) + 0.5
        if d > 6 * med and d > 8:
            flags.append({"t": t, "kind": "sudden change", "note": f"frame difference {d:.0f} vs normal {med:.1f} (possible warp, pop or glitch)"})
    # sharpness by shot
    by = defaultdict(list)
    for t, s in sharp:
        by[shot_of(t, cuts)].append(s)
    shots = {k: float(np.median(v)) for k, v in by.items()}
    overall = float(np.median(list(shots.values()))) if shots else 0
    soft = [{"shot": k + 1, "sharpness": round(v), "vs_median": round(v / (overall + 1e-9), 2)} for k, v in sorted(shots.items())]
    for s in soft:
        if s["vs_median"] < 0.45:
            flags.append({"t": cuts[s["shot"] - 1], "kind": "soft shot", "note": f"shot {s['shot']} is {s['vs_median']}x as sharp as the rest"})
    return flags, soft


# 5. text -------------------------------------------------------------------------------------------------------------
def ocr(img, scale=1.0):
    import pytesseract

    if scale != 1.0:
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    words = []
    for src in (g, 255 - g):  # light text on dark and dark text on light
        d = pytesseract.image_to_data(src, config="--psm 11", output_type=pytesseract.Output.DICT)
        for w, c in zip(d["text"], d["conf"]):
            w = w.strip()
            if w and float(c) >= 70 and re.search(r"[A-Za-z0-9$]", w):
                words.append(w)
    return words


def norm(w):
    return re.sub(r"[^a-z0-9$]", "", w.lower())


def close(w, allowed):
    """OCR often drops a first letter or swaps one ('uesday', 'vednesday'): count those as the allowed word."""
    if w in allowed:
        return True
    for a in allowed:
        if len(a) >= 4 and (w in a or a in w) and abs(len(a) - len(w)) <= 2:
            return True
        if len(w) >= 3 and len(a) >= 5 and w in a:  # a fragment of an allowed word ('cessing' in 'processing')
            return True
        if len(a) == len(w) and len(w) >= 4 and sum(x != y for x, y in zip(a, w)) <= 1:
            return True
    return False


def app_words(paths):
    words = set()
    for p in paths:
        fr, fps, _ = read_frames(p, step=10)
        for _, f in fr:
            words |= {norm(w) for w in ocr(f)}
    words.discard("")
    return words


def text_check(frames, fps, captions, expect, allow, extra=frozenset()):
    every = max(1, int(round(fps / 2)))
    seen = defaultdict(list)
    phone_seen = defaultdict(list)
    for i, (t, f) in enumerate(frames):
        if i % every:
            continue
        for w in set(ocr(f)):
            seen[norm(w)].append(t)
        if expect:
            # what a phone shows: the 1080 frame at about half size
            joined = " ".join(norm(w) for w in ocr(f, 0.5))
            for ph in expect:
                key = [norm(x) for x in ph.split() if norm(x)]
                if key and sum(1 for k in key if k in joined) >= max(1, int(len(key) * 0.7)):
                    phone_seen[ph].append(t)
    allowed = {norm(w) for c in captions for w in (c["text"] + " " + c["who"]).split()}
    allowed |= {norm(w) for ph in expect for w in ph.split()}
    allowed |= {norm(x) for w in allow for x in w.split()}
    allowed |= set(extra)
    allowed.discard("")
    stray = []
    for w, ts in seen.items():
        if len(w) < 3 or close(w, allowed):
            continue
        plate = bool(re.fullmatch(r"(?=.*\d)(?=.*[a-z])[a-z0-9]{5,8}", w))
        if plate or len(ts) >= 2:
            stray.append({"text": w, "first": ts[0], "times": len(ts), "possible_plate_or_code": plate})
    readable = [{"phrase": ph, "readable_at_phone_size": bool(phone_seen.get(ph)), "first": (phone_seen.get(ph) or [None])[0]} for ph in expect]
    return stray, readable


# 6. hook -------------------------------------------------------------------------------------------------------------
def hook(frames, fps):
    first = [f for t, f in frames if t <= 1.0]
    if not first:
        return {}
    words = ocr(first[0])
    g = [cv2.cvtColor(cv2.resize(f, (270, 480)), cv2.COLOR_BGR2GRAY).astype(np.int16) for f in first]
    motion = float(np.mean([np.abs(a - b).mean() for a, b in zip(g, g[1:])])) if len(g) > 1 else 0
    return {"words_on_first_frame": len(words), "first_frame_text": " ".join(words)[:120], "motion_first_second": round(motion, 2), "readable_hook": len(words) >= 3}


# 7. speech -----------------------------------------------------------------------------------------------------------
def speech(path, captions):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", "8000", "-af", "highpass=f=200,lowpass=f=3400", "-f", "s16le", "-"], capture_output=True).stdout
    a = np.frombuffer(raw, dtype=np.int16).astype(np.float32)
    if a.size == 0:
        return [], []
    win = 800  # 0.1 s
    rms = np.array([np.sqrt(np.mean(a[i : i + win] ** 2)) for i in range(0, len(a) - win, win)])
    floor = np.percentile(rms, 30)
    loud = rms > max(floor * 3.0, 300)
    segs, start = [], None
    for i, v in enumerate(loud):
        t = i * 0.1
        if v and start is None:
            start = t
        if not v and start is not None:
            if t - start >= 0.2:
                segs.append((start, t))
            start = None
    issues = []
    base = float(np.percentile(rms, 25)) + 1e-6
    for c in captions:
        i0, i1 = int(c["s"] * 10), max(int(c["s"] * 10) + 1, int(c["e"] * 10))
        peak = float(np.percentile(rms[i0:i1], 80)) if i1 <= len(rms) else 0
        c["voice_over_floor"] = round(peak / base, 1)
        if peak / base < 2.0:
            issues.append({"t": c["s"], "kind": "voice too quiet", "note": f'"{c["text"]}" ({c["who"]}): the voice is only {peak / base:.1f}x the background; it may be hard to hear'})
    for s, e in segs:
        covered = any(c["s"] - 0.3 <= s <= c["e"] + 0.3 or c["s"] - 0.3 <= e <= c["e"] + 0.3 for c in captions)
        if not covered and e - s >= 0.5:
            issues.append({"t": s, "kind": "speech without caption", "note": f"sound like speech {fmt(s)} to {fmt(e)} has no caption (could be music or effects)"})
    return segs, issues


# report ----------------------------------------------------------------------------------------------------------------
def sheet(path, flags, out):
    cap = cv2.VideoCapture(path)
    tiles = []
    for fl in flags[:24]:
        cap.set(cv2.CAP_PROP_POS_MSEC, fl["t"] * 1000)
        ok, f = cap.read()
        if not ok:
            continue
        f = cv2.resize(f, (216, 384))
        cv2.rectangle(f, (0, 0), (216, 40), (0, 0, 0), -1)
        cv2.putText(f, f"{fl['t']:.2f}s {fl['kind'][:18]}", (6, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (90, 220, 255), 1, cv2.LINE_AA)
        tiles.append(f)
    if not tiles:
        return None
    while len(tiles) % 6:
        tiles.append(np.zeros_like(tiles[0]))
    rows = [np.hstack(tiles[i : i + 6]) for i in range(0, len(tiles), 6)]
    p = os.path.join(out, "flags.jpg")
    cv2.imwrite(p, np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 85])
    return p


def main():
    path, o = args_of(sys.argv[1:])
    out = o["--out"] or os.path.splitext(path)[0] + "_critic"
    os.makedirs(out, exist_ok=True)
    captions = json.load(open(o["--captions"])) if o["--captions"] else []
    expect = [x for x in o["--expect"].split("|") if x.strip()]
    allow = [x for x in o["--allow"].split("|") if x.strip()]
    quiet = [tuple(float(v) for v in r.split("-")) for r in o["--quiet"].split("|") if r.strip()]
    extra = app_words([x for x in o["--app"].split("|") if x.strip()])
    frames, fps, n = read_frames(path)
    dur = n / fps
    cuts = find_shots(frames)
    people = faces(frames, fps, cuts)
    flags, sharp = stability(frames, cuts, quiet)
    stray, readable = text_check(frames, fps, captions, expect, allow, extra)
    hk = hook(frames, fps)
    segs, sp = speech(path, captions)
    flags += sp
    for s in stray:
        flags.append({"t": s["first"], "kind": "stray text" if not s["possible_plate_or_code"] else "plate or code?", "note": f'"{s["text"]}" seen {s["times"]}x, not in captions or allowed words'})
    for r in readable:
        if not r["readable_at_phone_size"]:
            flags.append({"t": 0.0, "kind": "not readable", "note": f'"{r["phrase"]}" could not be read at phone size'})
    if not hk.get("readable_hook"):
        flags.append({"t": 0.0, "kind": "hook", "note": "no readable text on the first frame"})
    # people seen in only one shot when others recur: possible face drift
    multi = [p for p in people if len(p["shots"]) > 1]
    for p in people:
        if multi and len(p["shots"]) == 1 and p["seen"] >= 3:
            flags.append({"t": p["first"], "kind": "face drift?", "note": f"person {p['person']} appears only in shot {p['shots'][0]}: a new face, or a recurring character that changed"})
    flags.sort(key=lambda f: f["t"])
    rep = {"captions": captions, "video": path, "seconds": round(dur, 2), "shots": [round(c, 2) for c in cuts], "people": people, "sharpness": sharp, "readable": readable, "hook": hk, "speech": [[round(s, 1), round(e, 1)] for s, e in segs], "stray_text": stray, "flags": flags}
    json.dump(rep, open(os.path.join(out, "report.json"), "w"), indent=1)
    L = [f"# Critic report: {os.path.basename(path)}", "", f"{dur:.1f} s, {len(cuts)} shots (cuts at {', '.join(fmt(c) for c in cuts[1:]) or 'none'}).", ""]
    L += ["## Verdict", "", f"**{len(flags)} things to look at.**" if flags else "**Nothing flagged.**", ""]
    if flags:
        L += ["| Time | Check | What |", "| --- | --- | --- |"] + [f"| {fmt(f['t'])} | {f['kind']} | {f['note']} |" for f in flags] + [""]
    L += ["## People", "", "| Person | Seen | Shots | Match (avg / lowest) |", "| --- | --- | --- | --- |"]
    L += [f"| {p['person']} | {p['seen']} | {', '.join(map(str, p['shots']))} | {p['match_avg']} / {p['match_min']} |" for p in people] + [""]
    L += ["## Sharpness by shot", "", "| Shot | Sharpness | vs median |", "| --- | --- | --- |"] + [f"| {s['shot']} | {s['sharpness']} | {s['vs_median']} |" for s in sharp] + [""]
    if captions:
        L += ["## Voice level under each caption", "", "| Time | Who | Line | Voice vs background |", "| --- | --- | --- | --- |"] + [f"| {fmt(c['s'])} | {c['who']} | {c['text']} | {c.get('voice_over_floor')}x |" for c in captions] + [""]
    L += ["## Hook (first second)", "", f"Words on frame 1: {hk.get('words_on_first_frame')} ({hk.get('first_frame_text')!r}); motion: {hk.get('motion_first_second')}.", ""]
    if readable:
        L += ["## Readable at phone size", ""] + [f"- {'yes' if r['readable_at_phone_size'] else 'NO'}: \"{r['phrase']}\"" for r in readable] + [""]
    L += ["## Not checked here", "", "- Whether spoken words match the captions word for word (needs speech-to-text).", "- Taste: whether it's funny, clear or worth watching (a video model and real viewers judge that).", ""]
    open(os.path.join(out, "report.md"), "w").write("\n".join(L))
    sp = sheet(path, flags, out)
    print("\n".join(L))
    print(f"\nwritten: {out}/report.md, report.json" + (f", {sp}" if sp else ""))


if __name__ == "__main__":
    main()
