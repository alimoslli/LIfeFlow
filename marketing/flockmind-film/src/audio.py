# Music bed (120 BPM, made here from plain oscillators) plus quiet foley placed from out/<tl>/cues.json.
# Writes out/<tl>/mix.wav (48 kHz stereo). Loudness is set afterwards with ffmpeg loudnorm (-14 LUFS, two passes).
# Every effect has a soft attack (>= 3 ms) and sits well under the music: the owner hates loud pops.
import json, sys, wave, pathlib
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
TL = sys.argv[1] if len(sys.argv) > 1 else 'example'
OUT = ROOT / 'out' / TL
SR = 48000
meta = json.loads((OUT / 'meta.json').read_text())
TOTAL = meta['TOTAL']
SECTIONS = meta['music']                     # [[t, name], ...]
N = int(TOTAL * SR) + SR
rng = np.random.default_rng(11)
L = np.zeros(N); R = np.zeros(N)

def add(sig, t, gain=1.0, pan=0.0):
    i = int(round(t * SR))
    if i < 0: sig = sig[-i:]; i = 0
    if i >= N or len(sig) == 0: return
    sig = sig[: N - i]
    L[i:i + len(sig)] += sig * gain * np.sqrt(0.5 * (1 - pan))
    R[i:i + len(sig)] += sig * gain * np.sqrt(0.5 * (1 + pan))
def tt(d): return np.arange(int(d * SR)) / SR
def env(d, a=0.005, curve=6.0, rel=None):
    t = tt(d); e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-curve * t / d)
    if rel: e *= np.clip((d - t) / rel, 0, 1)
    return e
def band(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X[(f < lo) | (f > hi)] = 0; return np.fft.irfft(X, len(x))
def lowpass(x, fc):  # one-pole, fc may be an array
    fc = np.broadcast_to(fc, x.shape); a = np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); s = 0.0
    for i in range(len(x)): s = (1 - a[i]) * x[i] + a[i] * s; y[i] = s
    return y
def osc(freq, d, kind='sine', harm=10):
    t = tt(d); ph = 2 * np.pi * np.cumsum(np.broadcast_to(freq, t.shape)) / SR
    if kind == 'sine': return np.sin(ph)
    if kind == 'tri': return sum(((-1) ** k) * np.sin((2 * k + 1) * ph) / (2 * k + 1) ** 2 for k in range(harm)) * 0.81
    if kind == 'saw': return sum(np.sin(k * ph) / k for k in range(1, harm + 1)) * 0.55
midi = lambda m: 440 * 2 ** ((m - 69) / 12)

# ------------------------------------------------------------------ music
BEAT = 0.5; BAR = 2.0
CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 62, 66], [43, 55, 59, 62, 66], [45, 52, 57, 61, 64]]  # Dmaj9, Bm11, Gmaj7, A6
def section(t):
    s = SECTIONS[0][1]
    for t0, name in SECTIONS:
        if t >= t0 - 1e-6: s = name
    return s
def sec_start(name): return next(t for t, n in SECTIONS if n == name)

def kick():
    t = tt(0.35); f = 48 + 90 * np.exp(-t * 32)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(0.35, 0.004, 7)
def hat(d=0.045): return band(rng.standard_normal(int(d * SR)), 7500, 15000) * env(d, 0.002, 9) * 0.5
def pluck(m, d=0.32):
    x = osc(midi(m), d, 'saw', 8) * env(d, 0.004, 7)
    return lowpass(x, 2600 + 0 * x)
KICK = kick()
PL = {}
def pl(m):
    if m not in PL: PL[m] = pluck(m)
    return PL[m]

bars = int(TOTAL // BAR) + 1
for b in range(bars):
    t0 = b * BAR
    if t0 >= TOTAL: break
    ch = CHORDS[b % 4]
    # pad: detuned saws through a soft low-pass, swelling per bar
    for k in range(int(BAR / BEAT)):
        tb = t0 + k * BEAT
        if tb >= TOTAL: break
        sec = section(tb + 0.01)
        if k == 0 or section(tb - 0.01) != sec:
            d = BAR - k * BEAT + 0.4; pg = {'intro': 0.05, 'groove': 0.045, 'tension': 0.05, 'hold': 0.055, 'resolve': 0.0, 'build': 0.05, 'party': 0.04, 'outro': 0.06}.get(sec, 0.045)
            pad = np.zeros(int(d * SR))
            for m in ch[1:]:
                for det in (-0.08, 0.08): pad += osc(midi(m + 12) * (1 + det / 100), d, 'saw', 6)
            fc = 900 if sec == 'intro' else 1500 if sec != 'tension' else 1100 + 900 * np.linspace(0, 1, len(pad))
            pad = lowpass(pad, fc) * env(d, 0.25, 0.6, rel=0.35)
            add(pad, tb, pg)
        # bass
        if sec in ('groove', 'tension', 'build', 'party'):
            m = ch[0] - 12
            add(osc(midi(m), 0.46, 'tri') * env(0.46, 0.006, 3.5), tb, 0.22 if sec != 'tension' else 0.18)
        # drums
        if sec in ('groove', 'build', 'party'):
            add(KICK, tb, 0.3); add(hat(), tb + BEAT / 2, 0.08, 0.3)
            if k in (1, 3): add(band(rng.standard_normal(int(0.16 * SR)), 1200, 6000) * env(0.16, 0.003, 9), tb, 0.06, -0.1)
        elif sec == 'tension':
            if k in (0, 2): add(KICK, tb, 0.27)
            for q in range(4): add(hat(0.03), tb + q * BEAT / 4, 0.035 + 0.02 * q % 2, 0.3)
        elif sec == 'hold':
            if k == 0: add(KICK, tb, 0.26)
        # arpeggio plucks (8ths), quieter in the intro and hold
        if sec != 'resolve':
            arp = [ch[2] + 12, ch[3] + 12, ch[4] + 12, ch[3] + 24]
            for q in range(2):
                ga = {'intro': 0.03, 'groove': 0.045, 'tension': 0.04, 'hold': 0.03, 'build': 0.045, 'party': 0.05, 'outro': 0.03}.get(sec, 0.04)
                add(pl(arp[(k * 2 + q) % 4]), tb + q * BEAT / 2, ga, pan=0.35 if q else -0.35)

# a soft riser into each 'groove' start, and a resolve chord with a bell
for t0, name in SECTIONS:
    if name == 'groove' and t0 > 0.6:
        d = min(1.2, t0); r = tt(d); add(band(rng.standard_normal(len(r)), 1500, 8000) * (r / r[-1]) ** 3 * 0.18, t0 - d)
        add(KICK, t0, 0.5); add(osc(midi(38), 1.2) * env(1.2, 0.01, 4), t0, 0.22)
    if name == 'resolve':
        d = TOTAL - t0 + 0.3
        for m in (50, 57, 62, 66, 69, 74): add(lowpass(osc(midi(m), d, 'saw', 6), 1800 + 0 * tt(d)) * env(d, 0.02, 2.0, rel=0.4), t0, 0.035)
        for k, m in enumerate((86, 90, 93, 98)): add(osc(midi(m), 1.2) * env(1.2, 0.004, 5), t0 + 0.05 + k * 0.09, 0.035, -0.3 + 0.2 * k)

# ------------------------------------------------------------------ foley (quiet; film sound, not the app's)
CALL = {'chicken': (1700, 3), 'penguin': (1250, 2), 'turkey': (950, 4), 'cardinal': (2600, 3), 'phoenix': (2100, 5), 'owl': (650, 2), 'duck': (800, 2), 'parrot': (1900, 2)}
def chirp(kind):
    f0, n = CALL.get(kind, (1800, 3)); out = np.zeros(int(0.5 * SR))
    for k in range(n):
        d = 0.06 + 0.02 * (k == n - 1); t = tt(d)
        f = f0 * (1.0 + 0.35 * np.sin(np.pi * t / d)) * (1.15 if k % 2 else 1.0)
        s = osc(f, d) * np.sin(np.pi * t / d) ** 1.5
        i = int(k * 0.085 * SR); out[i:i + len(s)] += s
    return out
def noise_burst(d, lo, hi, a=0.003, curve=6): return band(rng.standard_normal(int(d * SR)), lo, hi) * env(d, a, curve)
def whoosh(d=0.45, lo=400, hi=5000):
    n = rng.standard_normal(int(d * SR)); t = tt(d); e = np.sin(np.pi * t / d) ** 2
    return band(n, lo, hi) * e
def key(): return noise_burst(0.018, 1800, 6500, 0.003, 9) * 0.8 + osc(260, 0.018) * env(0.018, 0.003, 8) * 0.25
def flap(d=0.6):
    out = np.zeros(int(d * SR))
    for k in range(int(d * 10)):
        b = noise_burst(0.06, 250, 1800, 0.008, 6); i = int(k / 10 * SR); out[i:i + len(b)] += b * (0.7 - 0.5 * k / (d * 10))
    return out
def bell(f, d=0.8): return (osc(f, d) + 0.35 * osc(f * 2.01, d) + 0.12 * osc(f * 3.98, d)) * env(d, 0.004, 5) * 0.5

for t, kind, arg in json.loads((OUT / 'cues.json').read_text()):
    pan = float(rng.uniform(-0.25, 0.35))
    if kind == 'key': add(key(), t + rng.uniform(-0.008, 0.008), 0.05 * rng.uniform(0.6, 1.0), 0.2)
    elif kind == 'enter': add(key(), t, 0.08, 0.2); add(osc(140, 0.05) * env(0.05, 0.003, 7), t, 0.05)
    elif kind == 'chirp': add(chirp(arg), t, 0.05, pan)
    elif kind == 'flap': add(flap(), t, 0.05, pan)
    elif kind in ('whoosh', 'cutin'): add(whoosh(0.4 if kind == 'whoosh' else 0.25), t - 0.18, 0.07 if kind == 'whoosh' else 0.05)
    elif kind == 'swish': add(whoosh(0.35, 800, 7000), t - 0.12, 0.04)
    elif kind == 'slide': add(whoosh(0.4, 300, 2500), t, 0.05)
    elif kind == 'roll': add(whoosh(0.55, 200, 2400), t, 0.045)
    elif kind == 'chime':  # the score answers the moment (a soft two-note phrase); not an app sound
        add(bell(midi(81), 1.0), t, 0.05, -0.2); add(bell(midi(86), 1.2), t + 0.16, 0.05, 0.2)
    elif kind == 'click': add(noise_burst(0.012, 2500, 8000, 0.003, 10), t, 0.10); add(osc(900, 0.01) * env(0.01, 0.003, 8), t, 0.03)
    elif kind == 'drop' or kind == 'resolve': pass  # handled by the music sections

mix = np.stack([L, R], 1)[: int(TOTAL * SR)]
fade = int(0.35 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
mix[: int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))[:, None]
mix /= max(1e-9, np.abs(mix).max()) / 0.7
with wave.open(str(OUT / 'mix.wav'), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('mix ok', mix.shape[0] / SR)
