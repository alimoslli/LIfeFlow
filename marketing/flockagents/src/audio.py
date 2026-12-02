# Music bed (120 BPM, made here from plain oscillators) plus quiet bird sounds placed from out/cues.json.
# Writes out/mix.wav (48 kHz stereo). Loudness is set afterwards with ffmpeg loudnorm (-14 LUFS).
import json, sys, wave, pathlib
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
SR = 48000
meta = json.loads((ROOT / 'out/timeline.json').read_text())
TOTAL = meta['TOTAL']
S = meta['START']
N = int(TOTAL * SR) + SR
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)

def add(sig, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N: return
    sig = sig[: N - i]
    L[i:i + len(sig)] += sig * gain * np.sqrt(0.5 * (1 - pan))
    R[i:i + len(sig)] += sig * gain * np.sqrt(0.5 * (1 + pan))

def tt(d): return np.arange(int(d * SR)) / SR
def env(d, a=0.005, r=None, curve=6.0):
    t = tt(d); e = np.minimum(1, t / max(a, 1e-4))
    return e * np.exp(-curve * t / d) if r is None else e * np.clip((d - t) / r, 0, 1)
def band(x, lo, hi):  # FFT band-pass for short buffers
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X[(f < lo) | (f > hi)] = 0; return np.fft.irfft(X, len(x))
def osc(freq, d, kind='sine', harm=8):
    t = tt(d); ph = 2 * np.pi * np.cumsum(np.broadcast_to(freq, t.shape)) / SR
    if kind == 'sine': return np.sin(ph)
    if kind == 'tri': return sum(((-1) ** k) * np.sin((2 * k + 1) * ph) / (2 * k + 1) ** 2 for k in range(harm)) * 0.81
    if kind == 'saw': return sum(np.sin(k * ph) / k for k in range(1, harm + 1)) * 0.6
    if kind == 'sq': return sum(np.sin((2 * k + 1) * ph) / (2 * k + 1) for k in range(harm)) * 0.8
midi = lambda m: 440 * 2 ** ((m - 69) / 12)

# ------------------------------------------------------------------ music
BEAT = 0.5; BAR = 2.0
CHORDS = [[48, 52, 55, 60], [45, 52, 57, 60], [41, 53, 57, 60], [43, 55, 59, 62]]  # C, Am, F, G
def chord_at(t): return CHORDS[int(t // BAR) % 4]
def section(t):
    if t < S['meet']: return 'intro'
    if t < S['homes']: return 'groove'
    if t < S['fun']: return 'bright'
    if t < S['fun'] + 5.5: return 'build'
    if t < S['window']: return 'party'
    if t < S['end']: return 'groove2'
    return 'outro'

def kick(): t = tt(0.32); f = 45 + 110 * np.exp(-t * 30); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
def hat(o=False): d = 0.18 if o else 0.05; return band(rng.standard_normal(int(d * SR)), 7000, 16000) * env(d, 0.001, curve=5 if o else 9) * 0.6
def clap():
    d = 0.22; n = band(rng.standard_normal(int(d * SR)), 900, 5000); e = env(d, 0.001, curve=10)
    for k in (0.0, 0.012, 0.024): e[int(k * SR):int(k * SR) + 60] += 0.8
    return n * e * 0.7
KICK = kick()

bars = int(TOTAL // BAR) + 1
for b in range(bars):
    t0 = b * BAR
    if t0 >= TOTAL: break
    sec = section(t0 + 0.01); ch = CHORDS[b % 4]
    # pad: soft additive chord, slow swell, the whole way through
    pg = {'intro': 0.05, 'groove': 0.05, 'bright': 0.05, 'build': 0.06, 'party': 0.04, 'groove2': 0.05, 'outro': 0.06}[sec]
    for m in ch[1:]:
        for det in (-0.06, 0.06):
            p = osc(midi(m + 12) * (1 + det / 100), BAR + 0.3, 'tri') * env(BAR + 0.3, 0.35, r=0.5)
            add(p, t0, pg, pan=det * 6)
    if sec != 'intro' or t0 >= 1.9:
        # bass on the beat
        for k in range(4):
            if sec in ('intro', 'outro') and k % 2: continue
            m = ch[0] - 12 if k != 3 else ch[0] - 12 + 7
            add(osc(midi(m), 0.45, 'tri') * env(0.45, 0.005, curve=4), t0 + k * BEAT, 0.20 if sec != 'intro' else 0.10)
    # plucky arpeggio, 8ths (16ths in the build and the party)
    if sec != 'outro':
        step = BEAT / (4 if sec in ('build', 'party') else 2)
        arp = [ch[1] + 12, ch[2] + 12, ch[3] + 12, ch[2] + 24]
        for k in range(int(BAR / step)):
            m = arp[k % 4]; d = 0.22
            g = {'intro': 0.035, 'groove': 0.045, 'bright': 0.05, 'build': 0.045, 'party': 0.05, 'groove2': 0.04}[sec]
            add(osc(midi(m), d, 'tri') * env(d, 0.002, curve=9), t0 + k * step, g, pan=0.35 if k % 2 else -0.35)
    # drums
    for k in range(8):
        tb = t0 + k * BEAT / 2
        if sec in ('groove', 'groove2'):
            if k in (0, 4): add(KICK, tb, 0.55)
            if k % 2 == 1: add(hat(), tb, 0.10, 0.3)
        elif sec == 'bright':
            if k % 2 == 0: add(KICK, tb, 0.6)
            if k in (2, 6): add(clap(), tb, 0.22, -0.1)
            if k % 2 == 1: add(hat(True), tb, 0.10, 0.3)
        elif sec == 'build':
            if k % 2 == 0: add(KICK, tb, 0.5)
            add(hat(), tb, 0.08 + 0.06 * ((tb - S['fun']) / 5.5), 0.3)
        elif sec == 'party':
            if k % 2 == 0: add(KICK, tb, 0.72)
            if k in (2, 6): add(clap(), tb, 0.30, -0.1)
            add(hat(k % 2 == 1), tb, 0.12, 0.3)
# hook: a soft riser into the "Meet" hit, and a cymbal-ish swell at the hit
r = tt(S['meet'] - 0.2); add(band(rng.standard_normal(len(r)), 2000, 9000) * (r / r[-1]) ** 2 * 0.25, 0.2, 0.5)
add(band(rng.standard_normal(int(1.6 * SR)), 3000, 14000) * env(1.6, 0.003, curve=4) * 0.25, S['meet'], 1.0)
add(KICK, S['meet'], 0.7)
# party lead: a chirpy little tune over the party
LEAD = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 74, 79]
t_party = S['fun'] + 5.5
for k, m in enumerate(LEAD * 2):
    tb = t_party + k * BEAT / 2
    if tb >= S['window'] - 0.05: break
    d = 0.24; f = midi(m) * (1 + 0.006 * np.sin(2 * np.pi * 6 * tt(d)))
    add(osc(f, d, 'sq', 6) * env(d, 0.003, curve=5), tb, 0.06, pan=0.15)
# outro: a held C chord with a bell on top
for m in (48, 55, 60, 64, 67, 72):
    add(osc(midi(m), 3.2, 'tri') * env(3.2, 0.02, curve=2.2), S['end'], 0.07)
for k, m in enumerate((84, 88, 91, 96)):
    add(osc(midi(m), 1.4) * env(1.4, 0.002, curve=5), S['end'] + 0.25 + k * 0.12, 0.05, pan=-0.3 + 0.2 * k)

# ------------------------------------------------------------------ bird sounds and foley (kept quiet)
CALL = {'chicken': (1700, 3), 'penguin': (1250, 2), 'turkey': (950, 4), 'cardinal': (2600, 3), 'phoenix': (2100, 5), 'owl': (650, 2), 'duck': (800, 2)}
def chirp(kind):
    f0, n = CALL.get(kind, (1800, 3)); out = np.zeros(int(0.5 * SR))
    for k in range(n):
        d = 0.06 + 0.02 * (k == n - 1); t = tt(d)
        f = f0 * (1.0 + 0.35 * np.sin(np.pi * t / d)) * (1.15 if k % 2 else 1.0)
        s = osc(f, d) * np.sin(np.pi * t / d) ** 1.5
        if kind in ('duck', 'turkey'): s = np.tanh(3 * s) * 0.7
        i = int(k * 0.085 * SR); out[i:i + len(s)] += s
    if kind == 'phoenix': out[: int(0.5 * SR)] += osc(f0 * 2, 0.5) * env(0.5, 0.01, curve=5) * 0.3
    return out
def noise_burst(d, lo, hi, a=0.01, curve=6): return band(rng.standard_normal(int(d * SR)), lo, hi) * env(d, a, curve=curve)
def flap(d=0.7):
    out = np.zeros(int(d * SR))
    for k in range(int(d * 11)):
        b = noise_burst(0.05, 300, 2500, 0.005, 8); i = int(k / 11 * SR); out[i:i + len(b)] += b * 0.7
    return out
def whoosh(d=0.4):
    n = rng.standard_normal(int(d * SR)); t = tt(d); e = np.sin(np.pi * t / d) ** 2
    return (band(n, 500, 3000) * 0.6 + band(n, 3000, 8000) * 0.3) * e
def click(): return noise_burst(0.012, 2000, 9000, 0.0005, 12) + osc(1800, 0.012) * env(0.012, 0.0005, curve=10) * 0.3
def blip(f0, f1, d=0.09): t = tt(d); return osc(f0 + (f1 - f0) * t / d, d) * env(d, 0.003, curve=5)
def bell(f, d=0.6): return (osc(f, d) + 0.4 * osc(f * 2.01, d) + 0.2 * osc(f * 3.02, d)) * env(d, 0.002, curve=6) * 0.5
def ratchet(d=0.5, up=False):
    out = np.zeros(int(d * SR)); n = 9
    for k in range(n):
        p = (k / n) ** (0.7 if not up else 1.3); i = int(p * (d - 0.02) * SR); c = click(); out[i:i + len(c)] += c * 0.6
    return out + whoosh(d) * 0.3

for t, kind, arg in json.loads((ROOT / 'out/cues.json').read_text()):
    pan = float(rng.uniform(-0.3, 0.4))
    if kind == 'chirp': add(chirp(arg), t, 0.11 if arg != 'phoenix' else 0.14, pan)
    elif kind == 'flap': add(flap(), t, 0.10, pan)
    elif kind in ('whoosh', 'swap'): add(whoosh(0.3 if kind == 'swap' else 0.4), t - 0.12, 0.10 if kind == 'swap' else 0.12)
    elif kind in ('tick', 'key'): add(click(), t, 0.25 if kind == 'key' else 0.15)
    elif kind == 'click': add(click(), t, 0.22); add(click(), t + 0.06, 0.12)
    elif kind == 'typing':
        for k in range(int(arg * 13)): add(click(), t + k / 13 + rng.uniform(0, 0.03), 0.05 * rng.uniform(0.5, 1), pan)
    elif kind == 'pop': add(blip(500, 1100), t, 0.12)
    elif kind == 'roll': add(ratchet(0.5), t, 0.18)
    elif kind == 'rollup': add(ratchet(0.45, True), t, 0.16)
    elif kind == 'slide': add(whoosh(0.7), t, 0.08)
    elif kind == 'think':
        for k, f in enumerate((900, 1100, 1300)): add(blip(f, f * 1.05, 0.06), t + k * 0.18, 0.06)
    elif kind == 'chick': add(chirp('cardinal')[: int(0.12 * SR)] * 0.7, t, 0.10, pan)
    elif kind == 'note': add(bell(1568, 0.7), t, 0.08)
    elif kind == 'snore': add(noise_burst(1.0, 150, 900, 0.4, 2.5), t, 0.10)
    elif kind == 'egg': add(bell(2093, 0.25), t, 0.12); add(blip(300, 180, 0.08), t, 0.07)
    elif kind == 'sparkle':
        for k in range(10): add(bell(rng.uniform(2500, 5000), 0.4), t + k * 0.07, 0.05, float(rng.uniform(-0.7, 0.7)))
    elif kind == 'bonk': add(blip(220, 90, 0.25), t, 0.20); add(noise_burst(0.05, 100, 1200, 0.001, 9), t, 0.20)
    elif kind == 'boing': d = 0.4; tt_ = tt(d); add(osc(300 + 250 * tt_ / d + 40 * np.sin(2 * np.pi * 14 * tt_), d) * env(d, 0.005, curve=4), t, 0.10)
    elif kind == 'swirl':
        for k in range(14): add(flap(0.4), t + k * 0.11, 0.05, float(rng.uniform(-0.8, 0.8)))
    elif kind == 'party': pass

mix = np.stack([L, R], 1)[: int(TOTAL * SR)]
fade = int(0.6 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
mix /= max(1e-9, np.abs(mix).max()) / 0.7
with wave.open(str(ROOT / 'out/mix.wav'), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok', mix.shape[0] / SR)
