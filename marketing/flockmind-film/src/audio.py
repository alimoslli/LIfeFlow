# Sound for a timeline: a 120 BPM music bed made here from plain oscillators, plus quiet foley from out/<tl>/cues.json.
# v2: music and foley on separate buses, section levels for real dynamics (a dip before the hit, a quieter read under the
# sign, a ringing end), a two-note signature for "needs you" (score, not an app sound), a soft thud, an air shelf, and a
# reverb tail. Writes out/<tl>/mix.wav; build.sh sets loudness to -14 LUFS / -1.5 dBTP.
# Every effect has a soft attack (>= 3 ms): the owner hates loud pops.
import json, sys, wave, pathlib
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
TL = sys.argv[1] if len(sys.argv) > 1 else 'example'
OUT = ROOT / 'out' / TL
SR = 48000
meta = json.loads((OUT / 'meta.json').read_text())
TOTAL = meta['TOTAL']
SECTIONS = meta['music']                     # [[t, name], ...]
N = int(TOTAL * SR) + 3 * SR
rng = np.random.default_rng(11)
BUS = {k: np.zeros((2, N)) for k in ('music', 'fx', 'verb')}

def add(sig, t, gain=1.0, pan=0.0, bus='music', send=0.0):
    i = int(round(t * SR))
    if i < 0: sig = sig[-i:]; i = 0
    if i >= N or len(sig) == 0: return
    sig = sig[: N - i]
    l, r = np.sqrt(0.5 * (1 - pan)), np.sqrt(0.5 * (1 + pan))
    BUS[bus][0, i:i + len(sig)] += sig * gain * l; BUS[bus][1, i:i + len(sig)] += sig * gain * r
    if send: BUS['verb'][0, i:i + len(sig)] += sig * gain * send * l; BUS['verb'][1, i:i + len(sig)] += sig * gain * send * r
def tt(d): return np.arange(int(d * SR)) / SR
def env(d, a=0.005, curve=6.0, rel=None):
    t = tt(d); e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-curve * t / d)
    if rel: e *= np.clip((d - t) / rel, 0, 1)
    return e
def band(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X[(f < lo) | (f > hi)] = 0; return np.fft.irfft(X, len(x))
def lowpass(x, fc):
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
LEVEL = {'intro': 0.55, 'calm': 0.45, 'groove': 0.9, 'build': 0.95, 'tension': 1.0, 'hold': 0.6, 'party': 1.0, 'resolve': 0.8, 'outro': 0.7}
def kick():
    t = tt(0.35); f = 48 + 90 * np.exp(-t * 32)
    return lowpass(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(0.35, 0.004, 7), 2500 + 0 * t)
def hat(d=0.045): return band(rng.standard_normal(int(d * SR)), 7000, 16000) * env(d, 0.002, 9) * 0.5
PL = {}
def pl(m):
    if m not in PL: d = 0.34; PL[m] = lowpass(osc(midi(m), d, 'saw', 8) * env(d, 0.004, 7), 3800 + 0 * tt(d))
    return PL[m]
KICK = kick()
t = 0.0
while t < TOTAL:
    b = int(t // BAR); ch = CHORDS[b % 4]; k = int(round((t % BAR) / BEAT)); sec = section(t + 0.01); lv = LEVEL.get(sec, 0.8)
    if sec == 'resolve': t += BEAT; continue
    if k == 0 or section(t - 0.01) != sec:  # pad
        d = BAR - k * BEAT + 0.5; pad = np.zeros(int(d * SR))
        for m in ch[1:]:
            for det in (-0.08, 0.08): pad += osc(midi(m + 12) * (1 + det / 100), d, 'saw', 6)
        fc = 800 if sec in ('intro', 'calm') else 1500 if sec != 'tension' else 1100 + 1200 * np.linspace(0, 1, len(pad))
        add(lowpass(pad, fc) * env(d, 0.25, 0.6, rel=0.35), t, 0.05 * lv, send=0.25)
    if sec in ('groove', 'tension', 'build', 'party'):
        add(osc(midi(ch[0] - 12), 0.46, 'tri') * env(0.46, 0.006, 3.5), t, 0.2 * lv)
    if sec in ('groove', 'build', 'party'):
        add(KICK, t, 0.3 * lv); add(hat(), t + BEAT / 2, 0.09 * lv, 0.3)
        if k in (1, 3): add(band(rng.standard_normal(int(0.16 * SR)), 1200, 7000) * env(0.16, 0.003, 9), t, 0.06 * lv, -0.1, send=0.2)
    elif sec == 'tension':
        if k in (0, 2): add(KICK, t, 0.27)
        for q in range(4): add(hat(0.03), t + q * BEAT / 4, 0.04 + 0.02 * (q % 2), 0.3)
    elif sec == 'hold' and k == 0: add(KICK, t, 0.18)
    arp = [ch[2] + 12, ch[3] + 12, ch[4] + 12, ch[3] + 24]
    for q in range(2):
        add(pl(arp[(k * 2 + q) % 4]), t + q * BEAT / 2, 0.045 * lv, pan=0.35 if q else -0.35, send=0.3)
    t += BEAT

# ------------------------------------------------------------------ foley (quiet; film sound, not the app's)
CALL = {'chicken': (1700, 3), 'penguin': (1250, 2), 'turkey': (950, 4), 'cardinal': (2600, 3), 'phoenix': (2100, 5), 'owl': (650, 2), 'duck': (800, 2), 'parrot': (1900, 2), 'robin': (2900, 3)}
def chirp(kind):
    f0, n = CALL.get(kind, (1800, 3)); out = np.zeros(int(0.5 * SR))
    for k in range(n):
        d = 0.06 + 0.02 * (k == n - 1); t_ = tt(d)
        s = osc(f0 * (1.0 + 0.35 * np.sin(np.pi * t_ / d)) * (1.15 if k % 2 else 1.0), d) * np.sin(np.pi * t_ / d) ** 1.5
        i = int(k * 0.085 * SR); out[i:i + len(s)] += s
    return out
def noise_burst(d, lo, hi, a=0.003, curve=6): return band(rng.standard_normal(int(d * SR)), lo, hi) * env(d, a, curve)
def whoosh(d=0.45, lo=400, hi=5000):
    n = rng.standard_normal(int(d * SR)); t_ = tt(d); return band(n, lo, hi) * np.sin(np.pi * t_ / d) ** 2
def key(): return noise_burst(0.018, 1800, 7000, 0.003, 9) * 0.8 + osc(260, 0.018) * env(0.018, 0.003, 8) * 0.25
def flap(d=0.6):
    out = np.zeros(int(d * SR))
    for k in range(int(d * 10)):
        b = noise_burst(0.06, 250, 1800, 0.008, 6); i = int(k / 10 * SR); out[i:i + len(b)] += b * (0.7 - 0.5 * k / (d * 10))
    return out
def bell(f, d=0.8): return (osc(f, d) + 0.35 * osc(f * 2.01, d) + 0.12 * osc(f * 3.98, d)) * env(d, 0.004, 5) * 0.5
music_gain = np.ones(N)
def duck(t0, t1, db, fade=0.05):  # a gain dip on the music bus
    i0, i1, f = int(t0 * SR), int(t1 * SR), int(fade * SR); g = 10 ** (db / 20)
    music_gain[i0:i1] = np.minimum(music_gain[i0:i1], g)
    music_gain[max(0, i0 - f):i0] = np.minimum(music_gain[max(0, i0 - f):i0], np.linspace(1, g, i0 - max(0, i0 - f)))
    music_gain[i1:i1 + f] = np.minimum(music_gain[i1:i1 + f], np.linspace(g, 1, len(music_gain[i1:i1 + f])))
for t0, kind, arg in json.loads((OUT / 'cues.json').read_text()):
    pan = float(rng.uniform(-0.25, 0.35))
    if kind == 'key': add(key(), t0 + rng.uniform(-0.008, 0.008), 0.05 * rng.uniform(0.6, 1.0), 0.2, 'fx')
    elif kind == 'enter': add(key(), t0, 0.09, 0.2, 'fx'); add(osc(140, 0.05) * env(0.05, 0.003, 7), t0, 0.05, 0, 'fx')
    elif kind == 'chirp': add(chirp(arg), t0, 0.045, pan, 'fx', send=0.2)
    elif kind == 'flap': add(flap(), t0, 0.06, pan, 'fx')
    elif kind in ('whoosh', 'cutin'): add(whoosh(0.4 if kind == 'whoosh' else 0.25), t0 - 0.18, 0.07, 0, 'fx')
    elif kind in ('swish', 'whip'): add(whoosh(0.3, 900, 9000), t0 - 0.1, 0.06 if kind == 'whip' else 0.04, 0.2, 'fx')
    elif kind == 'slide': add(whoosh(0.4, 300, 2500), t0, 0.05, 0, 'fx')
    elif kind == 'roll': add(whoosh(0.5, 200, 2400), t0, 0.05, 0, 'fx')
    elif kind == 'rollup': add(whoosh(0.4, 300, 3000)[::-1].copy(), t0, 0.04, 0, 'fx')
    elif kind == 'drop': add(KICK, t0, 0.45); add(osc(midi(38), 1.0) * env(1.0, 0.01, 4), t0, 0.2)
    elif kind == 'dip': duck(t0, t0 + 0.25, -6)
    elif kind == 'hit':  # the needs-you moment lands: low kick, sub and a bright swell
        add(KICK, t0, 0.6); add(osc(midi(38), 1.4) * env(1.4, 0.008, 3.5), t0, 0.35)
        r = tt(0.9); add(band(rng.standard_normal(len(r)), 3000, 12000) * env(0.9, 0.004, 4), t0, 0.06, 0, 'music', 0.5)
    elif kind == 'signature':  # the score's two-note phrase for "needs you" (not an app sound)
        add(bell(midi(83), 1.1), t0, 0.10, -0.2, 'fx', send=0.5); add(bell(midi(88), 1.4), t0 + 0.17, 0.10, 0.2, 'fx', send=0.5)
    elif kind == 'thud': add(lowpass(osc(70 + 0 * tt(0.4), 0.4) * env(0.4, 0.006, 6) + noise_burst(0.4, 60, 400, 0.004, 9) * 0.5, 600 + 0 * tt(0.4)), t0, 0.3, 0, 'fx')
    elif kind == 'tightclick': add(noise_burst(0.01, 2500, 9000, 0.003, 12), t0, 0.16, 0, 'fx'); add(osc(1100, 0.012) * env(0.012, 0.003, 9), t0, 0.05, 0, 'fx')
    elif kind == 'click': add(noise_burst(0.012, 2500, 8000, 0.003, 10), t0, 0.10, 0, 'fx')
    elif kind == 'rise': add(whoosh(0.35, 500, 6000), t0, 0.04, 0, 'fx')
    elif kind == 'end':  # resolve chord and bells that ring out under the wordmark
        d = TOTAL - t0 + 1.0
        for m in (50, 57, 62, 66, 69, 74): add(lowpass(osc(midi(m), d, 'saw', 6), 1600 + 0 * tt(d)) * env(d, 0.03, 2.2, rel=0.5), t0, 0.04, send=0.6)
        for k, m in enumerate((86, 90, 93, 98)): add(osc(midi(m), 1.4) * env(1.4, 0.004, 4), t0 + 0.1 + k * 0.11, 0.04, -0.3 + 0.2 * k, 'fx', send=0.8)
    elif kind == 'sparkle':
        for k in range(10): add(bell(rng.uniform(2500, 5000), 0.4), t0 + k * 0.07, 0.04, float(rng.uniform(-0.7, 0.7)), 'fx', send=0.4)
    elif kind == 'boing': d = 0.4; tt_ = tt(d); add(osc(300 + 250 * tt_ / d + 40 * np.sin(2 * np.pi * 14 * tt_), d) * env(d, 0.005, 4), t0, 0.08, 0, 'fx')
    elif kind == 'egg': add(bell(2093, 0.3), t0, 0.06, 0, 'fx', send=0.3)
    elif kind == 'swirl':
        for k in range(12): add(flap(0.4), t0 + k * 0.12, 0.03, float(rng.uniform(-0.8, 0.8)), 'fx')

# ------------------------------------------------------------------ mix: music gain, reverb, air shelf
def reverb(x, secs=1.6):
    ir = rng.standard_normal(int(secs * SR)) * np.exp(-tt(secs) * 4.5); ir = band(ir, 300, 9000); ir /= np.abs(ir).sum() ** 0.5 * 6
    n = len(x) + len(ir) - 1; L2 = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, L2) * np.fft.rfft(ir, L2), L2)[: len(x)]
mix = BUS['music'] * music_gain + BUS['fx'] + np.stack([reverb(BUS['verb'][0]), reverb(BUS['verb'][1])]) * 0.5
def shelf(x, f0=8000, db=3.0):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 + (10 ** (db / 20) - 1) / (1 + np.exp(-(f - f0) / 800)); return np.fft.irfft(X, len(x))
mix = np.stack([shelf(mix[0]), shelf(mix[1])])[:, : int(TOTAL * SR)].T
fade = int(0.3 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
mix[: int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))[:, None]
mix /= max(1e-9, np.abs(mix).max()) / 0.7
with wave.open(str(OUT / 'mix.wav'), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('mix ok', mix.shape[0] / SR)
