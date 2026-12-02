"""Quiet, specific sound for the Flockmind 3D film, made here from noise and oscillators (no samples, nothing downloaded).

  python3 -I sound/sfx.py style  -> out/style_audio.wav  (the 5 s style test)
  python3 -I sound/sfx.py film   -> out/film/audio.wav    (the animatic; cues from SHOT_CUES below, timing from film/film.json)
"""
import json
import pathlib
import sys
import wave

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
SR = 48000
rng = np.random.default_rng(3)


def tt(d):
    return np.arange(int(d * SR)) / SR


def env(d, a=0.004, curve=6.0, r=None):
    t = tt(d)
    e = np.minimum(1, t / max(a, 1e-4))
    return e * np.exp(-curve * t / d) if r is None else e * np.clip((d - t) / r, 0, 1)


def band(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X[(f < lo) | (f > hi)] = 0
    return np.fft.irfft(X, len(x))


def osc(freq, d):
    return np.sin(2 * np.pi * np.cumsum(np.broadcast_to(np.asarray(freq, float), tt(d).shape)) / SR)


def noise(d):
    return rng.standard_normal(int(d * SR))


# ---------------------------------------------------------------- the sounds
def room_tone(d):
    """A quiet night room: soft air, a far fridge hum, a faint city."""
    b = np.cumsum(noise(d)) * 0.02
    b = band(b - np.convolve(b, np.ones(4800) / 4800, mode="same"), 30, 900)
    hum = osc(55, d) * 0.25 + osc(110, d) * 0.12
    city = band(noise(d), 200, 2500) * 0.05
    out = b / (np.abs(b).max() + 1e-9) * 0.6 + hum * 0.3 + city
    return out / np.abs(out).max()


def lid_click():
    d = 0.09
    c = band(noise(d), 1800, 7000) * env(d, 0.0005, 18)
    th = osc(140, d) * env(d, 0.001, 12) * 0.6
    return c * 0.7 + th


def lid_settle():
    d = 0.18
    return band(noise(d), 120, 900) * env(d, 0.002, 9) * 0.8 + osc(90, d) * env(d, 0.002, 10) * 0.5


def wake():
    """The screen waking: a soft, rising two-note glow."""
    d = 1.1
    a = osc(523.25, d) * env(d, 0.25, 3.5)
    b = np.concatenate([np.zeros(int(0.18 * SR)), osc(783.99, d - 0.18) * env(d - 0.18, 0.25, 3.5)])
    shimmer = band(noise(d), 3000, 9000) * env(d, 0.4, 4) * 0.05
    return (a * 0.5 + b * 0.4 + shimmer)


def slide():
    """A little wooden drawer sliding out."""
    d = 0.42
    n = noise(d)
    out = np.zeros_like(n)
    for k, (lo, hi) in enumerate([(300, 900), (500, 1400), (800, 2000)]):
        seg_ = slice(k * len(n) // 3, (k + 1) * len(n) // 3)
        out[seg_] = band(n, lo, hi)[seg_]
    return out * env(d, 0.05, 2.5) * 0.8


def flap(n=3):
    one = band(noise(0.07), 400, 3000) * env(0.07, 0.01, 6)
    gap = int(0.085 * SR)
    out = np.zeros(gap * n + len(one))
    for k in range(n):
        out[k * gap:k * gap + len(one)] += one * (1 - 0.15 * k)
    return out * 0.6


CALL = {"chicken": (1700, 3), "penguin": (1250, 2), "turkey": (950, 4), "cardinal": (2600, 3), "phoenix": (2100, 5)}


def chirp(kind, bright=1.0):
    f0, n = CALL.get(kind, (1800, 3))
    out = np.zeros(int(0.5 * SR))
    for k in range(n):
        d = 0.06 + 0.01 * (k % 2)
        f = f0 * (1 + 0.35 * np.linspace(0, 1, int(d * SR)) ** 0.7) * (1.06 if k % 2 else 1.0)
        s = osc(f, d) * env(d, 0.004, 4) + osc(f * 2, d) * env(d, 0.004, 6) * 0.25 * bright
        i = int(k * 0.085 * SR)
        out[i:i + len(s)] += s
    return out * 0.5


def needs_call():
    """The penguin's 'needs you' call: two clear notes, a little urgent."""
    out = np.zeros(int(0.7 * SR))
    for k, (f, d) in enumerate([(1250, 0.12), (1680, 0.22)]):
        fr = f * (1 + 0.04 * np.sin(2 * np.pi * 9 * tt(d)))
        s = osc(fr, d) * env(d, 0.006, 2.5) + osc(fr * 2, d) * env(d, 0.006, 4) * 0.3
        i = int(k * 0.16 * SR)
        out[i:i + len(s)] += s
    return out * 0.6


def key_tap():
    d = 0.035
    return band(noise(d), 1500, 8000) * env(d, 0.0005, 14) * 0.5 + osc(320, d) * env(d, 0.001, 15) * 0.25


def pixel_keys(d=1.0):
    out = np.zeros(int(d * SR))
    for k in range(int(d / 0.09)):
        s = osc(2400 + 300 * (k % 3), 0.012) * env(0.012, 0.0005, 6) * 0.3
        i = int((k * 0.09 + rng.uniform(0, 0.02)) * SR)
        out[i:i + len(s)] += s
    return out


def drum_fingers(d=1.0):
    """Fingertips drumming on wood."""
    out = np.zeros(int(d * SR))
    k = 0
    t = 0.0
    while t < d - 0.1:
        s = band(noise(0.05), 100, 1200) * env(0.05, 0.001, 10) + osc(180 + 20 * (k % 4), 0.05) * env(0.05, 0.001, 12) * 0.6
        i = int(t * SR)
        out[i:i + len(s)] += s * (0.6 + 0.2 * (k % 4 == 3))
        t += 0.07 if k % 4 != 3 else 0.28
        k += 1
    return out * 0.7


def phone_tap():
    return osc(3200, 0.01) * env(0.01, 0.0005, 6) * 0.25


def swipe():
    d = 0.16
    return band(noise(d), 2000, 7000) * env(d, 0.03, 3) * 0.2


def chair_creak():
    d = 0.5
    f = 180 + 60 * np.sin(np.linspace(0, 3, int(d * SR)))
    return (osc(f, d) * 0.3 + band(noise(d), 200, 1500) * 0.5) * env(d, 0.05, 3) * 0.35


def paper_unroll():
    d = 0.5
    n = band(noise(d), 1200, 6000)
    flutter = 0.6 + 0.4 * np.sin(2 * np.pi * 22 * tt(d))
    return n * flutter * env(d, 0.02, 3) * 0.35


def trackpad_click():
    d = 0.03
    return band(noise(d), 2500, 9000) * env(d, 0.0003, 12) * 0.5 + osc(900, d) * env(d, 0.0005, 14) * 0.2


def whoosh(d=0.45):
    n = noise(d)
    lo = band(n, 300, 1500)
    hi = band(n, 1500, 6000)
    e = np.sin(np.pi * np.linspace(0, 1, len(n))) ** 2
    return (lo * 0.6 + hi * 0.3) * e * 0.5


def egg_pop():
    d = 0.08
    pop = osc(np.linspace(500, 1100, int(d * SR)), d) * env(d, 0.001, 8)
    bell = osc(1568, 0.6) * env(0.6, 0.002, 5) * 0.35
    out = np.zeros(len(bell) + int(0.06 * SR))
    out[:len(pop)] += pop * 0.6
    out[int(0.06 * SR):int(0.06 * SR) + len(bell)] += bell
    return out


def sparkle():
    out = np.zeros(int(0.9 * SR))
    for k, f in enumerate((2093, 2637, 3136, 4186)):
        s = osc(f, 0.5) * env(0.5, 0.002, 6) * 0.25
        i = int(k * 0.07 * SR)
        out[i:i + len(s)] += s
    return out


def bonk():
    d = 0.25
    return osc(np.linspace(220, 90, int(d * SR)), d) * env(d, 0.002, 7) * 0.8


def tick():
    d = 0.03
    return osc(1900, d) * env(d, 0.001, 10) * 0.3


def bell(f=1046.5, d=0.8):
    return osc(f, d) * env(d, 0.003, 4) * 0.35 + osc(f * 2.01, d) * env(d, 0.003, 7) * 0.1


def exhale():
    d = 1.1
    n = band(noise(d), 250, 2200)
    e = np.sin(np.pi * np.linspace(0, 1, len(n))) ** 1.5
    return n * e * 0.25


def mug_set():
    d = 0.12
    return (osc(1900, d) * 0.3 + osc(2900, d) * 0.15) * env(d, 0.001, 9) + band(noise(d), 150, 800) * env(d, 0.001, 14) * 0.6


def kick():
    t = tt(0.3)
    f = 45 + 110 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)


def party_bar():
    out = np.zeros(int(2.2 * SR))
    for k in range(8):
        i = int(k * 0.25 * SR)
        if k % 2 == 0:
            s = kick() * 0.7
            out[i:i + len(s)] += s
        h = band(noise(0.05), 7000, 15000) * env(0.05, 0.001, 9) * 0.3
        out[i + int(0.125 * SR):i + int(0.125 * SR) + len(h)] += h
    return out * 0.6


def pad(d, freqs=(261.6, 329.6, 392.0, 523.3)):
    out = sum(osc(f * (1 + det), d) for f in freqs for det in (-0.002, 0.002))
    e = np.minimum(1, tt(d) / 1.2) * np.clip((d - tt(d)) / 1.5, 0, 1)
    return out / (2 * len(freqs)) * e


# ---------------------------------------------------------------- mixing
class Mix:
    def __init__(self, seconds):
        self.n = int(seconds * SR) + SR
        self.L = np.zeros(self.n)
        self.R = np.zeros(self.n)

    def add(self, sig, t, db=-12.0, pan=0.0):
        i = int(max(0.0, t) * SR)
        if i >= self.n:
            return
        sig = np.asarray(sig)[: self.n - i]
        g = 10 ** (db / 20)
        self.L[i:i + len(sig)] += sig * g * np.sqrt(0.5 * (1 - pan))
        self.R[i:i + len(sig)] += sig * g * np.sqrt(0.5 * (1 + pan))

    def write(self, path, seconds, peak_db=-3.0):
        n = int(seconds * SR)
        st = np.stack([self.L[:n], self.R[:n]], 1)
        fade = int(0.05 * SR)
        st[:fade] *= np.linspace(0, 1, fade)[:, None]
        st[-fade:] *= np.linspace(1, 0, fade)[:, None]
        pk = np.abs(st).max() + 1e-9
        st = st / pk * 10 ** (peak_db / 20)
        pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(path), "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((np.clip(st, -1, 1) * 32767).astype("<i2").tobytes())


KINDS = ["turkey", "chicken", "cardinal", "penguin"]


def style_mix():
    tl = json.loads((ROOT / "timeline.json").read_text())
    S = tl["screen"]
    fr = lambda f: f / tl["fps"]
    m = Mix(5.0)
    m.add(room_tone(5.0), 0, -30)
    m.add(lid_click(), fr(tl["lid"]["grip"] + 1), -16, 0.1)
    m.add(lid_settle(), fr(64), -22, 0.1)
    m.add(wake(), fr(S["wake"]), -24)
    m.add(slide(), fr(S["homeIn"]), -24, 0.35)
    for i, t0 in enumerate(S["birds"]):
        m.add(flap(3), fr(t0), -30, 0.3)
        m.add(chirp(KINDS[i]), fr(t0 + S["flight"]) - 0.02, -27, 0.25 - i * 0.05)
    for k in range(6):
        m.add(key_tap(), fr(98) + k * 0.19 + (0.05 if k % 2 else 0), -32, -0.1)
    m.add(tick(), fr(S["youLabel"]), -30, 0.2)
    m.write(ROOT / "out" / "style_audio.wav", 5.0, peak_db=-6.0)


# cues per film shot: (time from the shot's start, sound, dB, pan)
SHOT_CUES = {
    "wait": [(0.1, "drum", -26, 0.3), (1.6, "drum", -26, 0.3), (3.0, "drum", -27, 0.3)] + [(0.5 + k, "tick", -32, -0.2) for k in range(4)],
    "scroll": [(0.2, "creak", -26, 0), (1.5, "tap", -28, 0), (1.9, "swipe", -30, 0), (2.5, "tap", -28, 0), (2.8, "swipe", -30, 0), (3.4, "swipe", -30, 0)],
    "reveal": [(0.0, "whoosh", -26, 0.2), (0.55, "slide", -22, 0.4)] + [(1.15 + 0.2 * i, f"flap", -28, 0.35) for i in range(4)] + [(1.95 + 0.2 * i, f"chirp:{k}", -24, 0.3 - 0.1 * i) for i, k in enumerate(KINDS)],
    "working": [(0.1, "pixkeys", -26, 0)],
    "thinking": [(0.2, "think", -28, 0)],
    "helpers": [(0.25, "chirp:chick", -26, 0.1), (0.55, "chirp:chick", -27, -0.1)],
    "done": [(0.15, "chirp:penguin", -22, 0), (0.25, "bell", -26, 0)],
    "label": [(0.75, "tick", -24, 0)],
    "lookaway": [(0.2, "tap", -30, -0.2), (0.6, "swipe", -32, -0.2), (0.75, "flap", -28, 0.3), (1.2, "needs", -24, 0.3), (2.0, "needs", -18, 0.3), (2.3, "creak", -28, 0)],
    "needs": [(1.0, "flap", -28, 0), (1.8, "paper", -22, 0), (2.4, "needs", -24, 0)],
    "click": [(0.45, "click", -18, 0), (0.6, "whoosh", -28, 0)] + [(1.2 + 0.12 * k, "key", -24, -0.1) for k in range(6)] + [(2.2, "chirp:penguin", -24, 0.2)],
    "egg": [(0.35, "egg", -20, 0), (1.8, "whoosh", -30, 0)],
    "warm": [(0.2, "exhale", -22, 0), (1.6, "mug", -24, 0.2), (0.0, "pad", -30, 0)],
    "phoenix": [(0.05, "sparkle", -22, 0), (0.3, "chirp:phoenix", -22, 0)],
    "limit": [(0.1, "paper", -22, 0), (2.2, "bonk", -20, 0), (2.25, "paper", -26, 0)],
    "homes": [(0.4 * k, "tick", -22, 0) for k in range(7)],
    "play": [(0.05, "whoosh", -22, 0), (0.4, "flap", -26, -0.3), (0.6, "flap", -26, 0.3), (1.3, "party", -22, 0)],
    "payoff": [(0.0, "pad5", -26, 0), (1.2, "chirp:chicken", -30, 0.3), (3.4, "bell", -30, 0)],
}


def sound(name):
    if name.startswith("chirp:"):
        k = name.split(":")[1]
        return chirp("chicken")[: int(0.2 * SR)] * 0.7 if k == "chick" else chirp(k)
    return {"drum": lambda: drum_fingers(1.0), "tick": tick, "creak": chair_creak, "tap": phone_tap, "swipe": swipe, "whoosh": whoosh, "slide": slide,
            "flap": lambda: flap(3), "pixkeys": lambda: pixel_keys(2.0), "think": lambda: np.concatenate([bell(1318, 0.25), bell(1568, 0.25), bell(1760, 0.3)]) * 0.5,
            "bell": bell, "needs": needs_call, "paper": paper_unroll, "click": trackpad_click, "key": key_tap, "egg": egg_pop, "exhale": exhale, "mug": mug_set,
            "pad": lambda: pad(2.6), "pad5": lambda: pad(5.0, (196.0, 293.7, 392.0, 493.9)), "sparkle": sparkle, "bonk": bonk, "party": party_bar}[name]()


def film_mix():
    fj = json.loads((ROOT / "film" / "film.json").read_text())
    total = sum(s["dur"] for s in fj["shots"])
    m = Mix(total)
    t0 = 0.0
    for s in fj["shots"]:
        if s["kind"] == "3d":
            m.add(room_tone(s["dur"]), t0, -30 if s["id"] not in ("warm", "payoff") else -28)
        else:
            m.add(room_tone(s["dur"]), t0, -38)
        for at, name, db, pan in SHOT_CUES.get(s["id"], []):
            m.add(sound(name), t0 + at, db, pan)
        t0 += s["dur"]
    m.write(ROOT / "out" / "film" / "audio.wav", total, peak_db=-4.0)


if __name__ == "__main__":
    {"style": style_mix, "film": film_mix}[sys.argv[1]]()
    print("ok")
