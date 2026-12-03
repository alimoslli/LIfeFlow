"""The music bed (made in code, 120 BPM) and quiet foley, mixed to the cut. Writes <work>/out/mix.wav (48 kHz stereo).
  python3 -I edit/audio.py <work> <timeline.json>
timeline.json: {"total": s, "sections": {...}, "cues": [[t, kind], ...]} written by assemble.py."""
import json
import sys

import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
WORK, TLP = sys.argv[1], sys.argv[2]
TL = json.load(open(TLP))
TOTAL = TL["total"]
N = int(TOTAL * SR) + SR
BPM = 120.0
BEAT = 60 / BPM
rng = np.random.default_rng(7)


def t_(d):
    return np.arange(int(d * SR)) / SR


def env(n, a, r):
    e = np.ones(n); na = max(1, int(a * SR)); e[:na] = np.linspace(0, 1, na)
    return e * np.exp(-np.arange(n) / SR / r)


def lp(x, f, o=2):
    return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)


def bp(x, f1, f2):
    return sosfilt(butter(2, [f1, f2], "band", fs=SR, output="sos"), x)


def mtof(m):
    return 440 * 2 ** ((m - 69) / 12)


def add(buf, x, t, g=1.0):
    i = int(t * SR)
    if i >= len(buf) or i + len(x) <= 0:
        return
    x = x[max(0, -i):]; i = max(0, i)
    n = min(len(x), len(buf) - i)
    buf[i:i + n] += x[:n] * g


def kick():
    tt = t_(0.45); f = 48 + 90 * np.exp(-tt * 28)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 7.5)
    return x + 0.25 * lp(rng.standard_normal(len(tt)), 3000) * np.exp(-tt * 120)


def hat(open_=False):
    tt = t_(0.25 if open_ else 0.06)
    return hp(rng.standard_normal(len(tt)), 7500) * np.exp(-tt * (18 if open_ else 70)) * 0.5


def clap():
    tt = t_(0.3); x = bp(rng.standard_normal(len(tt)), 900, 2600)
    e = sum(np.exp(-np.clip(tt - d, 0, None) * 60) * (tt >= d) for d in (0, 0.011, 0.023)) + 0.6 * np.exp(-tt * 14)
    return x * e * 0.6


def pluck(m, d=0.6, bright=1.0):
    tt = t_(d); f = mtof(m)
    x = sum(np.sin(2 * np.pi * f * k * tt + k) * (0.55 ** (k - 1)) * np.exp(-tt * (5 + 6 * k / bright)) for k in range(1, 6))
    return x * env(len(tt), 0.003, d)


def pad(ms, d):
    tt = t_(d); x = np.zeros(len(tt))
    for m in ms:
        for det in (-0.08, 0.0, 0.09):
            ph = rng.uniform(0, 6.28); f = mtof(m + det)
            x += (2 * ((f * tt + ph / 6.28) % 1) - 1) * 0.12
    x = lp(x, 1400)
    e = np.minimum(1, tt / 0.6) * np.minimum(1, (d - tt) / 0.5)
    return x * e


def bass(m, d):
    tt = t_(d); f = mtof(m)
    x = np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt)
    return x * env(len(tt), 0.005, d * 0.9) * np.minimum(1, (d - tt) / 0.03)


def lead(m, d):
    tt = t_(d); f = mtof(m) * (1 + 0.004 * np.sin(2 * np.pi * 5.5 * tt))
    ph = np.cumsum(f) / SR
    x = np.sign(np.sin(2 * np.pi * ph)) * 0.35 + np.sin(4 * np.pi * ph) * 0.2
    return lp(x, 3800) * env(len(tt), 0.005, d * 0.7)


# chords per bar (2 s): Am9, Fmaj7, Cmaj9, G6 -> the party lifts to F, G, Am, C
PROG = [[57, 60, 64, 67, 71], [53, 57, 60, 64], [48, 55, 59, 62, 64], [55, 59, 62, 64]]
ROOT = [45, 41, 48, 43]
PARTY = [[53, 57, 60, 64], [55, 59, 62, 67], [57, 60, 64, 67], [48, 52, 55, 60]]
PROOT = [41, 43, 45, 48]
S = TL["sections"]  # name -> [t0, t1]; "intro" is the 3D dive, "opening" the setup (empty when the cut has none)


def inside(t, name):
    a, b = S[name]
    return a <= t < b


KICKS = []
music = np.zeros((N,)); drums = np.zeros((N,)); fx = np.zeros((N,))
bar = 4 * BEAT
nbars = int(TOTAL / bar) + 2
ORG = S["opening"][1]; PRE = int(np.ceil(ORG / bar))  # the bar grid starts where the vlog starts (the opening gets its own bars before it)
for b in range(-PRE, nbars):
    t0 = ORG + b * bar
    party = S["party"][0] <= t0 < S["party"][1]
    ch, rt = (PARTY[b % 4], PROOT[b % 4]) if party else (PROG[b % 4], ROOT[b % 4])
    t0c = max(t0, 0.0)  # a bar that starts before 0 belongs to whatever plays at 0
    calm = inside(t0c, "opening") or inside(t0c, "intro") or inside(t0, "hook") or inside(t0, "turn") or t0 >= S["outro"][0]
    add(music, pad(ch, bar + 0.4), t0, 0.55 if calm else 0.4)
    if not inside(t0c, "intro") and t0 < S["outro"][0]:
        for k in range(8):  # eighth-note bass
            if calm and k % 4:
                continue
            add(music, bass(rt + (12 if k % 4 == 3 and party else 0), BEAT / 2 * 0.95), t0 + k * BEAT / 2, 0.55 if party else 0.42)
    # pluck arpeggio (16ths in the build, 8ths otherwise)
    arp = ch + [ch[1] + 12, ch[2] + 12]
    if not inside(t0c, "intro") and t0 < S["outro"][0] + bar:
        step = BEAT / 4 if (party or inside(t0, "build") or inside(t0, "needs")) else BEAT / 2
        for k in range(int(bar / step)):
            m = arp[(k * 3) % len(arp)] + 12
            add(music, pluck(m, 0.35, 1.4 if party else 1.0), t0 + k * step, (0.16 if not party else 0.2) * (1 if k % 2 == 0 else 0.7))
    if party:  # the chirpy tune
        mel = [72, 74, 76, 79, 76, 74, 72, 67]
        for k, m in enumerate(mel):
            add(music, lead(m + (2 if b % 2 else 0), BEAT * 0.45), t0 + k * BEAT / 2, 0.13)
    # drums
    for k in range(4):
        tb = t0 + k * BEAT
        if tb < 0 or tb >= TOTAL - 0.2 or inside(tb, "intro") or inside(tb, "hook") or tb >= S["outro"][0]:
            continue
        if inside(tb, "opening"):  # the download: light hats over the pad, no kick
            add(drums, lp(hat(), 11000), tb + BEAT / 2, 0.08)
            continue
        if inside(tb, "turn"):
            if k == 0:
                add(drums, kick(), tb, 0.5); KICKS.append(tb)
            continue
        full = party or tb >= S["build"][0] + 2 * bar
        if full or k in (0, 2):
            add(drums, kick(), tb, 1.0 if party else 0.62); KICKS.append(tb)
        if (full and k in (1, 3)) or party and k in (1, 3):
            add(drums, clap(), tb, 0.5 if party else 0.26)
        for h in range(2):
            add(drums, lp(hat(open_=(party and h == 1)), 11000), tb + h * BEAT / 2, (0.2 if party else 0.11) * (0.6 if h == 0 else 1))

# a riser into the party, and a soft swell into the hook
for name, d, g in (("party", 1.5, 0.07), ("build", 0.8, 0.04)):
    t1 = S[name][0]; tt = t_(d)
    x = lp(hp(rng.standard_normal(len(tt)), 1500), 6000) * (tt / d) ** 2
    add(fx, x, t1 - d, g)
# sidechain: duck music under kicks
kick_env = np.zeros(N)
for tk in KICKS:
    i = int(tk * SR)
    if i < N:
        n = min(int(0.22 * SR), N - i); kick_env[i:i + n] = np.maximum(kick_env[i:i + n], np.exp(-np.arange(n) / SR / 0.09))
music *= 1 - 0.45 * kick_env

# foley: quiet clicks, the app's chirp when a bird comes out, soft plops when eggs land, a whoosh for the Space slide
def click():
    tt = t_(0.03); return lp(hp(rng.standard_normal(len(tt)), 1800), 7000) * np.exp(-tt * 260) * 0.12


def chirp():
    tt = t_(0.16); f = 2600 + 1400 * np.sin(np.pi * tt / 0.16)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / 0.16) * 0.22


def plop():
    tt = t_(0.12); f = 700 * np.exp(-tt * 18) + 200
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 30) * 0.4


def whoosh():
    tt = t_(0.45); x = bp(rng.standard_normal(len(tt)), 400, 3000)
    return x * np.sin(np.pi * tt / 0.45) ** 2 * 0.25


for t, kind in TL["cues"]:
    add(fx, {"click": click, "chirp": chirp, "plop": plop, "whoosh": whoosh}[kind](), t, 1.0)

mix = 0.8 * music * np.where(np.arange(N) / SR < S["party"][0], 0.85, 1.0) + 0.75 * drums + 0.6 * fx
mix = mix[: int(TOTAL * SR)]
fade = int(1.2 * SR); mix[-fade:] *= np.linspace(1, 0, fade) ** 1.5
mix = np.tanh(mix * 0.9) / 0.9
# stereo: a little width on the music only
L = mix + 0.08 * np.roll(music[: len(mix)], 240)
R = mix + 0.08 * np.roll(music[: len(mix)], -240)
st = np.stack([L, R], 1); st /= np.abs(st).max() * 1.05
import wave
with wave.open(WORK + "/out/mix.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype("<i2").tobytes())
print("mix", len(st) / SR)
