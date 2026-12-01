#!/usr/bin/env python3
"""Bring real phone footage into the studio, ready to cut.

    python3 reel/ingest.py <project> <drive-file-id-or-local-path>[=name] [...more]

For each clip:
  1. downloads it from Google Drive (the file must be in a Drive the session can reach) or copies a local file
  2. makes an edit-ready copy: upright, 1080x1920, 30 fps, iPhone HDR (HLG/PQ) tone-mapped to normal colour
     (without this, iPhone footage plays washed out in browsers and on TikTok)
  3. transcribes the speech with word timings (faster-whisper, runs locally, nothing leaves the machine)
  4. writes a contact sheet so a person (or Claude) can see the clip at a glance

Output: public/reel/<project>/<clip>.mp4, reel/projects/<project>/<clip>.words.json, <clip>.sheet.jpg, clips.json
Originals are kept out of git (public/reel/ and reel/projects/*/raw/ are ignored).
"""
import json, os, re, subprocess, sys
from pathlib import Path

STUDIO = Path(__file__).resolve().parent.parent
TONEMAP = "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p"


def sh(*a, **k):
    return subprocess.run(a, check=True, capture_output=True, text=True, **k).stdout


def probe(p):
    j = json.loads(sh("ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(p)))
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    rot = 0
    for sd in v.get("side_data_list", []):
        if "rotation" in sd:
            rot = int(sd["rotation"])
    w, h = int(v["width"]), int(v["height"])
    if abs(rot) == 90:
        w, h = h, w
    return {
        "w": w,
        "h": h,
        "dur": float(j["format"]["duration"]),
        "hdr": v.get("color_transfer") in ("arib-std-b67", "smpte2084"),
        "audio": any(s["codec_type"] == "audio" for s in j["streams"]),
    }


def fetch(src, raw_dir):
    p = Path(src)
    if p.exists():
        return p
    # a Drive file id: direct download (large files need confirm=t)
    out = raw_dir / f"{src}.mov"
    if not out.exists():
        url = f"https://drive.usercontent.google.com/download?id={src}&export=download&confirm=t"
        sh("curl", "-sSfL", "--retry", "3", "-o", str(out), url)
    return out


def edit_copy(src, out, info):
    # fill a 9:16 frame: portrait clips scale to fit; landscape clips go over a blurred copy of themselves
    base = TONEMAP + "," if info["hdr"] else ""
    if info["w"] / info["h"] < 0.6:
        vf = f"{base}scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1"
        fc = None
    else:
        fc = f"[0:v]{base}split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=30:2,eq=brightness=-0.08[bg];[b]scale=1080:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,fps=30,setsar=1[v]"
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", str(src)]
    cmd += ["-filter_complex", fc, "-map", "[v]", "-map", "0:a?"] if fc else ["-vf", vf, "-map", "0:v:0", "-map", "0:a?"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]
    cmd += ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", str(out)]
    subprocess.run(cmd, check=True)


_model = None


def transcribe(clip):
    global _model
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")  # the XET mirror host is blocked by the network policy
    from faster_whisper import WhisperModel

    if _model is None:
        _model = WhisperModel(os.environ.get("REEL_WHISPER", "small.en"), device="cpu", compute_type="int8")
    # decode with ffmpeg ourselves (the installed PyAV is older than faster-whisper expects)
    import numpy as np

    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(clip), "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], check=True, capture_output=True).stdout
    audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0
    segs, _ = _model.transcribe(audio, word_timestamps=True, vad_filter=True, beam_size=5)
    words = []
    for s in segs:
        for w in s.words:
            words.append({"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3), "p": round(w.probability, 2)})
    return words


def sheet(clip, out, dur):
    n = 12
    fps = n / max(dur, 1)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(clip), "-vf", f"fps={fps:.4f},scale=270:-2,tile=6x2", "-frames:v", "1", str(out)], check=True)


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    proj, srcs = sys.argv[1], sys.argv[2:]
    if not re.fullmatch(r"[a-z0-9-]+", proj):
        sys.exit("project id: lowercase letters, digits and dashes")
    pdir = STUDIO / "reel/projects" / proj
    raw = pdir / "raw"
    pub = STUDIO / "public/reel" / proj
    for d in (raw, pub):
        d.mkdir(parents=True, exist_ok=True)
    index_f = pdir / "clips.json"
    index = json.loads(index_f.read_text()) if index_f.exists() else {}
    for arg in srcs:
        src, _, given = arg.partition("=")
        f = fetch(src, raw)
        name = re.sub(r"[^a-z0-9]+", "-", (given or Path(f).stem).lower()).strip("-")
        info = probe(f)
        out = pub / f"{name}.mp4"
        if not out.exists():
            print(f"{name}: {info['w']}x{info['h']} {info['dur']:.1f}s {'HDR' if info['hdr'] else 'SDR'} -> edit copy")
            edit_copy(f, out, info)
        wf = pdir / f"{name}.words.json"
        if not wf.exists() and info["audio"]:
            print(f"{name}: transcribing")
            wf.write_text(json.dumps(transcribe(out), indent=0))
        sheet(out, pdir / f"{name}.sheet.jpg", info["dur"])
        words = json.loads(wf.read_text()) if wf.exists() else []
        index[name] = {"source": src, "file": f"reel/{proj}/{name}.mp4", **info, "text": " ".join(w["w"] for w in words)}
        print(f"{name}: {index[name]['text'][:160]}")
    index_f.write_text(json.dumps(index, indent=1))


if __name__ == "__main__":
    main()
