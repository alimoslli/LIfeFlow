// Flockmind film (9:16, 1080x1920, 30 fps): the screen director and the compositor.
//  - texture(shot, frame): the laptop's desktop for a 3D shot (Blender maps it onto the display).
//  - frame(n, bg): one finished film frame: a 3D render (bg) or a shot from inside the screen, plus the words and captions.
// The desktop and every bird come from ../screen/lib.js (the app's own drawing code). The timing, words and voiceover
// come from film.json.
'use strict';
const OUT = document.getElementById('c');
const OX = OUT.getContext('2d');
const TEX = document.createElement('canvas');
let FJ = null, START = {}, TOTAL = 0;
const PIC = {};

// ---------------------------------------------------------------- the flock, in home space
const N4 = 4;
const slot = (i, len = LEN) => slotX(len, N4, i);                 // home-space x of bird i on the perch
const birdDesk = (i, len = LEN, dy = -14) => homeToDesk(slot(i, len), PERCH_Y + dy); // desktop point at the bird's body
const MID = deskToHome(780, 430);                                  // the middle of the screen, in home space
const working = (over = {}) => flockBirds(Object.fromEntries([0, 1, 2, 3].map((i) => [i, { mood: 'working', ...(over[i] ?? {}) }])));
const menuWorking = (n = 4) => ({ text: `${n} working` });

// A bird flying between two home-space points (k 0..1), wings flapping.
function flight(from, to, k, arc = 30) { const e = ease(k); return { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - Math.sin(e * Math.PI) * arc }; }

// ---------------------------------------------------------------- desktop state for each shot at shot-local time t (s), global frame f
const STATE = {
  open: (t, f) => ({ f, editor: { run: { label: 'Working', elapsed: 14 * 60 + 1 + t } } }),
  phone: (t, f) => ({ f, editor: { run: { label: 'Working', elapsed: 14 * 60 + 6 + t } } }),
  away: (t, f) => {
    const home = { x: slot(3), y: PERCH_Y - 3 }, k = seg(t, 2.5, 3.5);
    const b3 = k <= 0 ? { mood: 'working' } : { mood: 'needs', at: k < 1 ? flight(home, MID, k, 40) : { x: MID.x + Math.sin((t - 3.5) * 3) * 4, y: MID.y + Math.sin((t - 3.5) * 6) * 3 } };
    return { f, editor: {}, menu: k > 0 ? { text: '1 needs you', alert: true } : menuWorking(), home: { perchLen: LEN, working: true, needs: k > 0, birds: working({ 1: { mood: 'thinking' }, 2: { helpers: 2 }, 3: b3 }) } };
  },
  wait: (t, f) => ({ f, editor: { run: { label: 'Working', elapsed: 14 * 60 + 1 + t } } }),
  scroll: (t, f) => ({ f, editor: { run: { label: 'Working', elapsed: 14 * 60 + 5 + t } } }),
  reveal: (t, f) => {
    const homeIn = 0.55, perch = [0.85, 1.25], birds = [1.15, 1.35, 1.55, 1.75], fl = 0.8;
    const kIn = seg(t, homeIn, homeIn + 0.4);
    const homeX = Math.round(lerp(SCR.w + 40, SCR.w - 64, backOut(kIn, 1.2)));
    const len = lerp(0, LEN, ease(seg(t, perch[0], perch[1])));
    const bs = FLOCK.map((b, i) => ({ ...b }));
    bs.forEach((b, i) => {
      const k = seg(t, birds[i], birds[i] + fl);
      if (k <= 0) { b.hidden = true; return; }
      if (k < 1) { b.at = flight({ x: homeX + 22, y: PERCH_Y - 64 }, { x: slotX(len, N4, i) + (homeX - (SCR.w - 64)), y: PERCH_Y - 3 }, k, 34 + i * 6); b.mood = 'onit'; }
      else { const s = t - birds[i] - fl; b.dip = s < 0.07 ? 1 : 0; b.mood = s < 0.25 ? 'onit' : 'working'; }
    });
    const n = birds.filter((s) => t > s + fl + 0.25).length;
    return { f, editor: { run: { label: 'Working', elapsed: 14 * 60 + 9 + t } }, menu: n ? menuWorking(n) : null, home: t < homeIn ? null : { homeX, perchLen: len, working: t > birds[0], birds: bs } };
  },
  working: (t, f) => ({ f, editor: {}, menu: menuWorking(), home: { perchLen: LEN, working: true, birds: working({ 1: { mood: 'thinking' } }) } }),
  thinking: (t, f) => ({ f, editor: {}, menu: menuWorking(), home: { perchLen: LEN, working: true, birds: working({ 1: { mood: 'thinking' } }) } }),
  helpers: (t, f) => ({ f, editor: {}, menu: menuWorking(), home: { perchLen: LEN, working: true, birds: working({ 1: { mood: 'thinking' }, 2: { helpers: 2 } }) } }),
  done: (t, f) => ({ f, editor: {}, menu: menuWorking(3), home: { perchLen: LEN, working: true, birds: working({ 1: { mood: 'thinking' }, 2: { helpers: 2 }, 3: { mood: 'done', dt: t - 0.15 } }) } }),
  label: (t, f) => {
    const p0 = birdDesk(0, LEN, 40), p1 = birdDesk(0, LEN, -12);
    const k = ease(seg(t, 0.1, 0.75));
    return { f, editor: {}, menu: menuWorking(3), cursor: { x: lerp(p0.x - 60, p1.x + 4, k), y: lerp(p0.y + 50, p1.y, k) },
      home: { perchLen: LEN, working: true, hover: t > 0.75 ? 0 : -1, birds: working({ 0: { pop: seg(t, 0.75, 0.95) }, 1: { mood: 'thinking' }, 2: { helpers: 2 }, 3: { mood: 'asleep' } }) } };
  },
  lookaway: (t, f) => {
    const home = { x: slot(3), y: PERCH_Y - 3 }, k = seg(t, 0.7, 1.9);
    const b3 = k <= 0 ? { mood: 'working' } : { mood: 'needs', at: k < 1 ? flight(home, MID, k, 40) : { x: MID.x + Math.sin((t - 1.9) * 3) * 4, y: MID.y + Math.sin((t - 1.9) * 6) * 3 } };
    return { f, editor: {}, menu: k > 0 ? { text: '1 needs you', alert: true } : menuWorking(), home: { perchLen: LEN, working: true, needs: k > 0, birds: working({ 1: { mood: 'thinking' }, 2: { helpers: 2 }, 3: b3 }) } };
  },
  needs: (t, f) => {
    const home = { x: slot(3), y: PERCH_Y - 3 };
    let b3;
    if (t < 1.0) b3 = { mood: 'needs', at: { x: MID.x + Math.sin(t * 3) * 4, y: MID.y + Math.sin(t * 6) * 3 } };
    else if (t < 1.7) b3 = { mood: 'needs', at: flight(MID, home, seg(t, 1.0, 1.7), 24) };
    else b3 = { mood: 'alert', label: { flag: 'needs', text: 'Needs you' }, pop: seg(t, 1.7, 1.9) };
    return { f, editor: {}, menu: { text: '1 needs you', alert: true },
      home: { perchLen: LEN, working: true, needs: true, birds: working({ 1: { mood: 'thinking' }, 2: { helpers: 2 }, 3: b3 }), sign: { roll: rollAt(t, 1.8), who: 3, name: 'Marketing', c: FLOCK[3].c, text: ASK } } };
  },
  click: (t, f) => {
    const answered = t > 0.55;
    const typed = 'Friday'.slice(0, Math.max(0, Math.floor((t - 1.2) / 0.12)));
    const sd = homeToDesk(slot(1.6), PERCH_Y + 50);
    const k = ease(seg(t, 0.0, 0.4));
    return { f, editor: { tab: answered ? 'posts' : 'sign-in', typed }, menu: answered ? menuWorking(3) : { text: '1 needs you', alert: true },
      cursor: answered ? { x: lerp(sd.x, 560, ease(seg(t, 0.6, 1.1))), y: lerp(sd.y, 760, ease(seg(t, 0.6, 1.1))) } : { x: lerp(sd.x - 50, sd.x, k), y: lerp(sd.y + 40, sd.y, k), press: t > 0.4 ? seg(t, 0.4, 0.55) : 0 },
      home: { perchLen: LEN, working: true, needs: !answered, birds: working({ 1: { mood: 'thinking' }, 2: { helpers: 2 }, 3: answered ? { mood: t < 2.3 ? 'onit' : 'working' } : { mood: 'alert', label: { flag: 'needs', text: 'Needs you' } } }),
        sign: { roll: rollAt(t + 10, 0, 10.55), who: 3, name: 'Marketing', c: FLOCK[3].c, text: ASK } } };
  },
  egg: (t, f) => ({ f, editor: { tab: 'posts', typed: 'Friday' }, menu: menuWorking(3),
    home: { perchLen: LEN, working: true, birds: working({ 1: { mood: 'thinking' }, 2: t < 0.3 ? { helpers: 2 } : { mood: 'egg', eggs: 1, dt: t - 0.3 } }) },
    window: t > 1.75 ? () => flockWindow(seg(t, 1.75, 2.1)) : null }),
  warm: (t, f) => ({ f, editor: { tab: 'posts', typed: 'Friday' }, menu: menuWorking(3), home: { perchLen: LEN, working: true, birds: working({ 1: { mood: 'thinking' }, 2: { mood: 'hum', eggs: 1 } }) } }),
  phoenix: (t, f) => ({ f, editor: {}, menu: menuWorking(3), home: { perchLen: LEN, working: true, birds: working({ 1: { mood: 'thinking' }, 2: { mood: 'hum', eggs: 1 } }) },
    after: () => withHomeCam(() => { const U = Math.round(1.6 * cam.Z * 1.25), k = easeOut(seg(t, 0.05, 0.4)); drawBird({ kind: 'phoenix', mood: 'stretch', t, cx: sx(slot(1.5)), feetY: sy(PERCH_Y - 70) + Math.round((1 - k) * 6) * U, U, alpha: k }); }) }),
  limit: (t, f) => {
    const out = t > 2.2;
    return { f, editor: {}, menu: menuWorking(3), home: { perchLen: LEN, working: true, battery: out ? 100 : 85,
      birds: working({ 1: { mood: 'thinking' }, 2: out ? { out: true, label: t > 2.9 ? { flag: 'out', text: 'Back at 5:00 PM' } : null, pop: seg(t, 2.9, 3.1) } : {} }),
      sign: out ? { roll: rollAt(t, 2.2), name: 'Usage', c: '#6b4f35', text: "You've hit your 5-hour limit. Your birds are out of juice until 5:00 PM." }
        : { roll: rollAt(t, 0.1), name: 'Usage', c: '#6b4f35', text: "You've used 85% of your 5-hour limit. It resets at 5:00 PM." } } };
  },
  homes: (t, f) => {
    const order = ['honey', 'rocket', 'lighthouse', 'ufo', 'balloon', 'windmill', 'treehouse'], i = clamp(Math.floor(t / 0.4), 0, 6);
    return { f, editor: {}, menu: menuWorking(), home: { kind: order[i], perchLen: LEN, working: true, birds: working({ 1: { mood: 'thinking' } }) } };
  },
  play: (t, f) => ({ f, editor: {}, menu: menuWorking() }),
  payoff: (t, f) => ({ f, editor: {}, menu: menuWorking(), home: { perchLen: LEN, working: true, birds: working({ 1: { mood: 'thinking' }, 2: { eggs: 1 } }) } }),
};

// The real Flockmind window (the brief's screenshot), floating on the desktop: today's finished work in plain words.
function flockWindow(a) {
  const im = PIC.flock; if (!im) return;
  const w = 900, h = 680, Z = cam.Z * 0.62, x = sx(250), y = sy(150) + Math.round((1 - easeOut(a)) * 40 * cam.Z);
  g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 40 * Z; g.shadowOffsetY = 12 * Z;
  rrect(x, y, w * Z, h * Z, 14 * Z); g.fillStyle = '#fff'; g.fill(); g.restore();
  g.save(); g.globalAlpha = a; rrect(x, y, w * Z, h * Z, 14 * Z); g.clip(); g.imageSmoothingEnabled = true; g.drawImage(im, x, y, w * Z, h * Z); g.restore();
  return { x, y, Z };
}

// ---------------------------------------------------------------- shots from inside the screen: camera + focus per shot
// cam: [Zdesk, desktop point x, y, output fx, fy]; spot: desktop point to keep lit (the rest dims)
const SCREEN_CAM = {
  working: (t) => { const p = birdDesk(0); return { cam: [6.25, p.x + 4 * t, p.y, 540, 1080], spot: p }; },
  thinking: (t) => { const p = birdDesk(1); return { cam: [6.25, p.x + 8 + 4 * t, p.y - 4, 540, 1080], spot: { x: p.x + 8, y: p.y - 6 } }; },
  helpers: (t) => { const p = birdDesk(2); return { cam: [6.25, p.x + 18 + 4 * t, p.y, 540, 1080], spot: { x: p.x + 18, y: p.y } }; },
  done: (t) => { const p = birdDesk(3); return { cam: [6.25, p.x + 6 + 3 * t, p.y - 8, 540, 1080], spot: { x: p.x + 6, y: p.y - 10 } }; },
  label: (t) => { const p = birdDesk(0, LEN, -40); return { cam: [5.0, p.x + 30, p.y, 540, 980], spot: { x: p.x + 20, y: p.y } }; },
  needs: (t) => {
    const m = homeToDesk(MID.x, MID.y), s = homeToDesk(slot(1.7), PERCH_Y + 30);
    const k = ease(seg(t, 0.8, 2.2));
    return { cam: [lerp(5.0, 3.0, k), lerp(m.x, s.x, k), lerp(m.y, s.y, k), 540, lerp(1000, 960, k)], spot: { x: lerp(m.x, s.x, k), y: lerp(m.y, s.y, k) } };
  },
  click: (t) => {
    const s = homeToDesk(slot(1.7), PERCH_Y + 30), term = { x: 500, y: 690 };
    const k = ease(seg(t, 0.55, 1.3));
    return { cam: [lerp(3.0, 2.0, k), lerp(s.x, term.x, k), lerp(s.y, term.y, k), 540, 960], spot: null };
  },
  egg: (t) => {
    if (t < 1.75) { const p = birdDesk(2); return { cam: [6.25, p.x + 30, p.y, 540, 1080], spot: { x: p.x + 30, y: p.y } }; }
    const k = ease(seg(t, 1.75, 3.6));
    return { cam: [lerp(2.6, 4.2, k), lerp(520, 405, k), lerp(330, 500, k), 540, 960], spot: k > 0.5 ? { x: 405, y: 500 } : null };
  },
  phoenix: (t) => { const p = homeToDesk(slot(1.5), PERCH_Y - 70); return { cam: [5.2, p.x, p.y - 14, 540, 1000], spot: { x: p.x, y: p.y - 14 } }; },
  limit: (t) => {
    const s = homeToDesk(slot(1.7), PERCH_Y + 30), b = birdDesk(2, LEN, -4), k = ease(seg(t, 2.0, 2.7));
    return { cam: [lerp(3.0, 5.0, k), lerp(s.x, b.x, k), lerp(s.y, b.y - 20, k), 540, 960], spot: null };
  },
  homes: (t) => { const p = homeToDesk(SCR.w - 150, PERCH_Y - 20); return { cam: [3.0, p.x, p.y, 540, 980], spot: null }; },
};

// ---------------------------------------------------------------- words and captions (one typeface: Inter)
function bigWords(text, a, y = 330, size = 104) {
  if (!text || a <= 0) return;
  const sc = OX.createLinearGradient(0, y - size * 2.2, 0, y + size * 1.6);
  sc.addColorStop(0, 'rgba(6,8,16,0)'); sc.addColorStop(0.45, `rgba(6,8,16,${0.42 * a})`); sc.addColorStop(1, 'rgba(6,8,16,0)');
  OX.fillStyle = sc; OX.fillRect(0, y - size * 2.2, 1080, size * 3.8);
  OX.save(); OX.globalAlpha = a; OX.font = `800 ${size}px Inter`; OX.textAlign = 'center'; OX.textBaseline = 'alphabetic';
  OX.shadowColor = 'rgba(0,0,0,.55)'; OX.shadowBlur = 30; OX.fillStyle = '#ffffff';
  const lines = wrapText(text, 960, OX.font);
  lines.forEach((l, i) => OX.fillText(l, 540, y + Math.round((1 - easeOut(a)) * 18) + i * size * 1.08));
  OX.restore();
}
function caption(text, a) {
  if (!text || a <= 0) return;
  const font = '600 42px Inter', ls = wrapText(text, 900, font), lh = 56, h = ls.length * lh + 36, y = 1720 - h;
  OX.save(); OX.globalAlpha = a; OX.font = font; const wmax = Math.max(...ls.map((l) => OX.measureText(l).width)) + 56;
  OX.fillStyle = 'rgba(8,10,18,.62)'; OX.beginPath(); OX.roundRect(540 - wmax / 2, y, wmax, h, 26); OX.fill();
  OX.fillStyle = '#fff'; OX.textAlign = 'center'; OX.textBaseline = 'top'; ls.forEach((l, k) => OX.fillText(l, 540, y + 20 + k * lh)); OX.restore();
}
function wrapText(text, maxW, font) {
  OX.font = font; const out = []; let line = '';
  for (const w of text.split(' ')) { const nx = line ? line + ' ' + w : w; if (OX.measureText(nx).width > maxW && line) { out.push(line); line = w; } else line = nx; }
  out.push(line); return out;
}
const fadeIn = (t, a, b, d = 0.18) => Math.min(seg(t, a, a + d), 1 - seg(t, b - d, b));

// ---------------------------------------------------------------- shots
function shotAt(T) { for (const s of FJ.shots) if (T < START[s.id] + s.dur) return s; return FJ.shots[FJ.shots.length - 1]; }

function drawScreenShot(s, t, f) {
  W = OUT.width; H = OUT.height; g = OX;
  if (s.id === 'play') return drawPlay(t);
  const c = SCREEN_CAM[s.id](t);
  camera(...c.cam);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  desktop(STATE[s.id](t, f));
  if (c.spot) { // dim everything but the focal point
    const x = sx(c.spot.x), y = sy(c.spot.y), r0 = 260, r1 = 900;
    const gr = g.createRadialGradient(x, y, r0, x, y, r1); gr.addColorStop(0, 'rgba(6,8,18,0)'); gr.addColorStop(1, 'rgba(6,8,18,.62)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
}
function drawPlay(t) {
  OX.fillStyle = '#0b0e19'; OX.fillRect(0, 0, 1080, 1920);
  const im = t < 1.3 ? PIC.murm : t < 1.95 ? PIC.partyIn : PIC.partyMid;
  if (!im) return;
  const src = t < 1.3 ? [0, 92, 1000, 501] : [262, 0, 540, 534];
  const sc = 1040 / src[2], w = src[2] * sc, h = src[3] * sc, x = 20, y = 960 - h / 2 + 60;
  OX.save(); OX.beginPath(); OX.roundRect(x, y, w, h, 28); OX.clip(); OX.imageSmoothingEnabled = true; OX.drawImage(im, ...src, x, y, w, h); OX.restore();
  if (t < 1.3) { // the shortcut, as keycaps
    for (const [k, lab] of [[0, '⌥'], [1, 'X']]) {
      const kx = 540 - 110 + k * 130, ky = y - 150;
      OX.save(); OX.shadowColor = 'rgba(0,0,0,.45)'; OX.shadowBlur = 16; OX.fillStyle = '#f4f6fa'; OX.beginPath(); OX.roundRect(kx, ky, 100, 100, 20); OX.fill(); OX.restore();
      OX.fillStyle = '#1a2230'; OX.font = '700 48px Inter'; OX.textAlign = 'center'; OX.textBaseline = 'middle'; OX.fillText(lab, kx + 50, ky + 48);
    }
  }
}

const BG = new Map();
async function bgImage(url) {
  if (BG.has(url)) return BG.get(url);
  const im = new Image(); await new Promise((r) => { im.onload = r; im.onerror = r; im.src = url; });
  BG.clear(); BG.set(url, im); return im;
}

window.FILMAPI = {
  async ready() {
    FJ = await (await fetch('film.json')).json();
    let t = 0; for (const s of FJ.shots) { START[s.id] = t; t += s.dur; } TOTAL = t;
    await Promise.all([document.fonts.load('800 50px Inter'), document.fonts.load('600 20px Inter'), document.fonts.load('500 20px Inter'), document.fonts.load('20px "JetBrains Mono"'),
      document.fonts.load('700 11px Silkscreen'), document.fonts.load('26px VT323')]);
    const files = { flock: 'img16.jpg', murm: 'img15.jpg', partyIn: 'img13.jpg', partyMid: 'img14.jpg' };
    await Promise.all(Object.entries(files).map(([k, f]) => new Promise((r) => { const im = new Image(); im.onload = () => { PIC[k] = im; r(); }; im.onerror = r; im.src = '../../flockagents/brief/' + f; })));
    return { total: TOTAL, frames: Math.round(TOTAL * FJ.fps), start: START, shots: FJ.shots };
  },
  // The desktop for a 3D shot at shot-local frame lf, at (3840 x 2400) * scale.
  async texture(id, lf, scale = 0.5) {
    TEX.width = Math.round(3840 * scale); TEX.height = Math.round(2400 * scale);
    const tg = TEX.getContext('2d');
    await settle(() => { g = tg; W = TEX.width; H = TEX.height; cam = { Z: 2.5 * scale, px: 0, py: 0 }; tg.clearRect(0, 0, W, H); desktop(STATE[id](lf / 30, Math.round(START[id] * 30) + lf)); });
    return TEX.toDataURL('image/png');
  },
  // One finished frame. bg: URL of the 3D render for 3D shots.
  async frame(n, bg) {
    const T = n / FJ.fps, s = shotAt(T), t = T - START[s.id];
    let im = null;
    if (s.kind === '3d' && bg) im = await bgImage(bg);
    await settle(() => {
      OX.setTransform(1, 0, 0, 1, 0, 0); OX.globalAlpha = 1;
      if (s.kind === '3d') { OX.fillStyle = '#000'; OX.fillRect(0, 0, 1080, 1920); if (im && im.naturalWidth) { OX.imageSmoothingEnabled = true; OX.drawImage(im, 0, 0, 1080, 1920); } }
      else drawScreenShot(s, t, n);
      for (const [a, b, text, y, size] of s.words) bigWords(text, fadeIn(t, a, b >= s.dur - 0.01 ? 1e9 : b), y ?? 330, size ?? 104);
      for (const [a, b, text] of s.vo) caption(text, fadeIn(t, a, b, 0.12));
    });
    return OUT.toDataURL('image/png');
  },
};
