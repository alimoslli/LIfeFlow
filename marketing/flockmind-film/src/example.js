// The 10-second style example, v2 (after the creative review).
// 0-1.0   the day starts: a claude command card over the perch stub; Enter; the perch slides out; the API bird at its laptop.
// 1.0-3.0 macro pan along the perch: Codex, Gemini CLI and Cursor chats start (a card for each), each gets its bird.
// 3.0-3.75 look away: he's writing in a doc; the perch is soft at the top edge.
// 3.75-5.5 the Codex chat needs him: its bird leaves the perch toward the middle of the screen; the camera follows it to
//          a hero close-up with its red "Needs you" label.
// 5.5-7.5 whip to the sign as it drops with the question; held to read.
// 7.5-8.5 one click on the sign: the Codex terminal comes to the front, its question bar centred.
// 8.5-10  Flockmind, alone, the perch line drawing under it.
// 120 BPM: every cut is on a beat (1.0, 3.0, 5.5, 7.5, 8.5); 3.0 -> 5.5 is one continuous move.
'use strict';
const TOTAL = 10;
const HOME = 'ufo', LEN = 300;
const GEO = homeGeo(HOME, LEN);
const CHATS = {
  api: { kind: 'cardinal', name: 'API', short: 'Fixing sign-in', c: '#a3201f', slot: 3, start: 0.9 },
  mkt: { kind: 'penguin', name: 'Marketing', short: 'Drafting posts', c: '#3d5a80', slot: 2, start: 1.5 },
  web: { kind: 'owl', name: 'Web', short: 'Writing tests', c: '#6b4f35', slot: 1, start: 2.15 },
  search: { kind: 'parrot', name: 'Search', short: 'Writing code', c: '#2f7a3e', slot: 0, start: 2.8 },
};
const ASK = 'Which launch date should the posts use: Friday or Monday?';
const FLY = { from: 3.75, dur: 0.6, target: { x: 1190, y: 470 } };
const CLICK = 7.75, RAISE = 7.85;
const CUTS = [1.0, 3.0, 5.5, 7.5, 8.5];

// ---------------------------------------------------------------- windows
const DOC = ['# Launch notes', '', '## Waitlist', '- Email goes out Thursday', '- Posts on TikTok, Instagram and X', '', '## Open questions', '- Price page copy', '- Which screenshots for the store'];
const doc = {
  id: 'doc', x: 1004, y: 300, w: 516, h: 400, title: 'launch-notes.md', depth: 1, openAt: -1,
  draw(win, ox, oy) {
    const T = NOW / 1000, X = win.x + ox + 22, Y = win.y + oy + 58;
    g.textBaseline = 'middle';
    DOC.forEach((l, i) => {
      const h1 = l.startsWith('# '), h2 = l.startsWith('## ');
      g.font = h1 ? SANS(20, 700) : h2 ? SANS(15, 700) : SANS(14, 400); g.fillStyle = h1 || h2 ? '#eef0f8' : '#aeb5cc';
      g.fillText(l.replace(/^#+ /, ''), sx(X), sy(Y + i * 25 + (h1 ? 0 : 6)));
    });
    const typed = '- Who records the voiceover?', n = Math.max(0, Math.min(typed.length, Math.floor((T - 2.95) * 16)));
    g.font = SANS(14, 400); g.fillStyle = '#e6e9f5'; const s = typed.slice(0, n), yy = sy(Y + DOC.length * 25 + 6);
    g.fillText(s, sx(X), yy); if (Math.floor(T * 2.4) % 2 === 0 || n < typed.length) { g.fillStyle = '#9fb4ff'; g.fillRect(sx(X) + g.measureText(s).width + P(1), yy - P(9), P(1.6), P(18)); }
  },
};
const WINS = {
  api: termWin('api', 470, 380, 500, 182, 'api — claude', -1, 0.96, [{ at: -1, segs: [p_('~/acme/api '), pr_('❯ '), tx_('claude "fix the sign-in loop"')] }, { at: 0.75, segs: [tl_('● '), tx_('Read src/auth/session.ts')] }]),
  web: termWin('web', 480, 590, 500, 170, 'web — gemini', -1, 0.95, [{ at: -1, segs: [p_('~/acme/web '), pr_('❯ '), tx_('gemini -i "test the cart"')] }]),
  doc,
  mkt: termWin('mkt', 996, 560, 524, 250, 'site — codex', -1, 1, [
    { at: -1, segs: [p_('~/acme/site '), pr_('❯ '), tx_('codex "draft launch posts"')] },
    { at: -1, segs: [dm_('• '), tx_('Read docs/launch.md')] },
    { at: -1, segs: [dm_('• '), tx_('Drafted posts for TikTok, Instagram and X')] },
    { at: -1, segs: [] },
    { at: 3.7, segs: [['Which launch date should the posts use:', TC.ask, 700]], bar: TC.bar },
    { at: 3.7, segs: [['Friday or Monday?', TC.ask, 700]], bar: TC.bar },
    { at: 3.8, segs: [pr_('› ')], caret: TC.txt },
  ]),
};
const ORDER = ['api', 'web', 'mkt', 'doc'];
// The command cards (close-ups of each chat's window as it starts) - [chat, appears, title, segs, typing rate]
const CARDS = [
  ['api', 0.05, 'api — claude', [[' ❯ ', TC.prompt, 700], ['claude "fix the sign-in loop"', TC.txt]], 48],
  ['mkt', 1.12, 'site — codex', [[' ❯ ', TC.prompt, 700], ['codex "draft launch posts"', TC.txt]], 80],
  ['web', 1.77, 'web — gemini', [[' ❯ ', TC.prompt, 700], ['gemini -i "test the cart"', TC.txt]], 80],
  ['search', 2.42, 'search — Cursor', [[' Agent  ', '#c3a6ff', 700], ['Add fuzzy matching', TC.txt]], 70],
];

// ---------------------------------------------------------------- the flock
function flyPos(T) {
  const home = { x: GEO.slot(4, CHATS.mkt.slot), y: PERCH_Y - 3 * HS }, k = clamp((T - FLY.from) / FLY.dur);
  const e = k >= 1 ? 1 : 1 - Math.pow(2, -10 * k) * (1 + 0.08 * 10 * k * Math.cos(k * 4)); // ease-out-expo with an 8% overshoot that settles
  const settle = 1 + 0.08 * Math.sin(Math.min(1, k) * Math.PI) * (k > 0.6 ? 1 : 0) * (1 - seg(T, FLY.from + FLY.dur, FLY.from + FLY.dur + 0.25));
  const bob = Math.sin((T - FLY.from) * 6.5) * 2.6 * seg(T, FLY.from + 0.4, FLY.from + 0.8);
  return { x: lerp(home.x, FLY.target.x, e), y: lerp(home.y, FLY.target.y, e) - Math.sin(clamp(e) * Math.PI) * 26 + bob, k };
}
function flockAt(T, heroSeparate) {
  const out = [];
  for (const [id, c] of Object.entries(CHATS)) {
    if (T < c.start) continue;
    const b = { ...c, id, mood: 'working', dt: id.length * 0.31 };
    if (id === 'mkt' && T >= FLY.from) {
      if (heroSeparate) continue;
      b.at = flyPos(T); b.mood = 'needs'; b.label = { flag: 'needs', text: 'Needs you' }; b.pop = seg(T, FLY.from + 0.08, FLY.from + 0.3);
    }
    out.push(b);
  }
  return out;
}
// The flying bird and its label, drawn on the hero layer (never dimmed).
function heroBird(T) {
  const Zh = cam.Z * HS, U = 1.6 * Zh, p = flyPos(T), cx = sx(p.x), fy = sy(p.y);
  drawBird({ kind: 'penguin', mood: 'needs', t: T, cx, feetY: fy, U });
  UI.set(g, Zh); UI.setBattery(null);
  const pop = easeOut(seg(T, FLY.from + 0.08, FLY.from + 0.3)); if (pop <= 0) return;
  const headTop = fy - 31 * Zh, top = headTop - 10;
  g.save(); g.translate(0, Math.round((1 - pop) * 14 * Zh)); g.globalAlpha = pop;
  UI.label(cx, top, headTop, 'Marketing', 'Needs you', UI.LOOK[HOME], 'placard', 'needs', CHATS.mkt.c); g.restore();
}

// ---------------------------------------------------------------- the camera (a function of time, so moves can follow the bird)
const HEROZ = 9; // U = 18: the bird's body is 288 px, 430 px with its wings out
function camT(T) {
  if (T < 1.0) { const k = ease(seg(T, 0.55, 1.0)); return { Z: 8, cx: lerp(1466, 1420, k), cy: lerp(214, 206, k) }; }
  if (T < 3.0) { const k = (T - 1.0) / 2.0; return { Z: 8 * (1 + 0.04 * k), cx: 1418 - k * 290, cy: 206 }; }
  if (T < 5.5) {
    const look = { Z: 4 * (1 + 0.03 * seg(T, 3.0, 3.75)), cx: 1262, cy: 445 };
    if (T < FLY.from) return look;
    const p = flyPos(T), k = 1 - Math.pow(2, -9 * seg(T, FLY.from, FLY.from + 0.7));
    const Z = Math.exp(lerp(Math.log(look.Z), Math.log(HEROZ), k)), want = { cx: p.x, cy: p.y - 12 + (960 - 800) / Z };
    const hold = 1 + 0.035 * seg(T, 4.45, 5.5);
    return { Z: Z * hold, cx: lerp(look.cx, want.cx, k), cy: lerp(look.cy, want.cy, k) };
  }
  if (T < 7.5) { // whip from the hero bird to the sign, then a slow push while it's read
    const from = { Z: HEROZ * 1.035, cx: FLY.target.x, cy: FLY.target.y - 12 + 160 / HEROZ }, to = { Z: 3.1, cx: 1275, cy: 300 };
    const k = ease(seg(T, 5.5, 5.72)), Z = Math.exp(lerp(Math.log(from.Z), Math.log(to.Z), k)) * (1 + 0.03 * seg(T, 5.72, 7.5));
    return { Z, cx: lerp(from.cx, to.cx, k), cy: lerp(from.cy, to.cy, k) };
  }
  if (T < 8.5) { const k = ease(seg(T, 7.8, 8.12)); return { Z: lerp(3.1 * 1.03, 3.2, k), cx: lerp(1275, 1250, k), cy: lerp(300, 703, k) }; }
  return { Z: 3.2, cx: 1250, cy: 703 };
}
function motionAt(T) {
  if (CUTS.some((c) => Math.abs(c - T) <= 1.01 / FPS)) return null;
  const a = camT(T - 0.5 / FPS), b = camT(T + 0.5 / FPS);
  return { dx: (b.cx - a.cx) * b.Z, dy: (b.cy - a.cy) * b.Z, dz: b.Z / a.Z };
}

// ---------------------------------------------------------------- draw
function draw(T) {
  if (T >= 8.5) return endCard(T - 8.5);
  cam = camT(T);
  const par = { x: cam.cx, y: cam.cy };
  const needs = T >= FLY.from, flying = T >= FLY.from && T < 5.5;
  const perchLen = T < 0.65 ? 26 : lerp(26, LEN, easeOut(seg(T, 0.65, 0.9)));
  const raised = T >= RAISE;
  const order = raised ? ORDER.filter((x) => x !== 'mkt') : ORDER;
  const back = () => {
    wallpaper(par);
    for (const id of order) windowFrame({ ...WINS[id], alpha: 1, scale: 1, active: id === (T < 3.0 ? 'api' : 'doc') }, par);
    menuBar(par, 'Terminal');
  };
  const front = () => {
    perchScene({ home: HOME, perchLen, working: T >= 0.65, needs, n: 4, birds: flockAt(T, flying), sign: { roll: rollAt(T, 5.6), name: 'Marketing', c: CHATS.mkt.c, text: ASK, who: 1 } });
    if (T >= 7.45 && T < 8.0) { const a = { x: 1420, y: 420 }, b = { x: 1322, y: 318 }, c = glide(T, 7.45, CLICK - 0.02, a, b); cursor(c.x, c.y, T >= CLICK ? seg(T, CLICK, CLICK + 0.4) : 0); }
  };
  // the raised terminal (cause and effect: it comes forward over everything else)
  const raisedWin = () => {
    if (!raised) return;
    const k = easeOut(seg(T, RAISE, RAISE + 0.35)), w = WINS.mkt;
    g.save(); g.translate(0, (1 - k) * 40); windowFrame({ ...w, alpha: 1, scale: 0.96 + 0.04 * k, active: true, focus: 0.6 * k, depth: 1 }, par); g.restore();
  };
  let o;
  if (T < 3.0) o = { backBlur: 44, backDim: 0.55, glow: [{ x: W / 2, y: 900, r: 620, c: 'rgba(70,80,220,.25)' }] };
  else if (T < FLY.from) o = { backBlur: 0, frontBlur: 10, glow: [{ x: W / 2, y: 1000, r: 620, c: 'rgba(70,80,220,.18)' }] };
  else if (T < 5.5) { const d = 0.65 * seg(T, FLY.from, FLY.from + 0.25); o = { backBlur: 6 * d, backDim: d, frontDim: d, frontBlur: 4 * d, hero: () => heroBird(T), glow: [{ x: W / 2, y: 800, r: 600, c: 'rgba(229,72,77,.22)' }] }; }
  else if (T < 7.5) o = { backBlur: 40, backDim: 0.6, glow: [{ x: W / 2, y: sy(300), r: 620, c: 'rgba(70,80,220,.25)' }], whip: T < 5.75, spot: { x: W / 2, y: sy(296), r: 620, a: 0.55 } };
  else { const d = 0.7 * seg(T, RAISE, RAISE + 0.3); o = { backBlur: 40 * (1 - seg(T, 7.8, 8.0)) + 6 * d, backDim: Math.max(0.6 * (1 - seg(T, 7.8, 8.0)), d), frontDim: d, hero: raisedWin, glow: [{ x: W / 2, y: 960, r: 600, c: 'rgba(255,180,84,.14)' }] }; }
  o.motion = motionAt(T); o.bloom = 0.3;
  composite(back, front, o);
  // command cards above each new bird
  for (const [id, at, title, segs, rate] of CARDS) {
    const t = T - at, a = Math.min(seg(t, 0, 0.12), 1 - seg(t, 0.5, 0.62)); if (a <= 0) continue;
    const n = Math.floor(Math.max(0, t - 0.06) * rate), x = id === 'api' ? sx(1440) : sx(GEO.slot(4, CHATS[id].slot));
    termCard(clamp(x, 300, W - 300), 300, title, segs, n, a, { caret: true, w: 560 });
  }
  if (T >= 1.2 && T < 2.98) titleCard('Every chat gets a bird.', T - 1.2, 1.78);
  if (T >= 4.55 && T < 5.5) titleCard('It finds you.', T - 4.55, 0.95);
  if (T >= 8.0 && T < 8.5) titleCard('One click.', T - 8.0, 0.5, 84);
}
// Flockmind alone on black; a cyan perch line draws under it.
function endCard(t) {
  const c = OUT; g = OUT; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = 'none'; c.fillStyle = '#07080c'; c.fillRect(0, 0, W, H);
  const rg = c.createRadialGradient(W / 2, 900, 0, W / 2, 900, 600); rg.addColorStop(0, `rgba(70,80,220,${0.25 * seg(t, 0, 0.6)})`); rg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = rg; c.fillRect(0, 0, W, H);
  g.save(); g.letterSpacing = '-3px'; revealWords('Flockmind', W / 2, 960, '700 150px "Inter Display"', t - 0.05, { dur: 0.55, rise: 26, glow: 'rgba(120,130,255,.5)' }); g.restore();
  const k = easeOut(seg(t, 0.2, 0.8)), lw = 520 * k;
  c.save(); c.shadowColor = 'rgba(79,208,255,.9)'; c.shadowBlur = 18; c.fillStyle = 'rgba(160,236,255,.95)'; c.fillRect(W / 2 - lw / 2, 1010, lw, 4); c.restore();
  grain(0.035);
}

function cues() {
  const typed = (t0, n, rate) => { for (let k = 0; k < n; k++) cue(t0 + 0.06 + k / rate, 'key'); };
  typed(0.05, 26, 48); cue(0.62, 'enter'); cue(0.66, 'slide'); cue(0.92, 'chirp', 'cardinal');
  cue(1.0, 'drop');
  typed(1.12, 22, 80); cue(1.45, 'enter'); cue(1.52, 'chirp', 'penguin');
  typed(1.77, 22, 80); cue(2.1, 'enter'); cue(2.17, 'chirp', 'owl');
  typed(2.42, 18, 70); cue(2.75, 'enter'); cue(2.82, 'chirp', 'parrot');
  for (let k = 0; k < 9; k++) cue(3.02 + k / 16 + 0.02 * (k % 3), 'key');
  cue(3.5, 'dip'); cue(3.75, 'hit'); cue(3.8, 'flap', 'penguin'); cue(3.88, 'signature');
  cue(5.5, 'whip'); cue(5.6, 'roll'); cue(5.9, 'thud');
  cue(CLICK, 'tightclick'); cue(RAISE, 'rise'); cue(8.5, 'end');
}
makeFilm({ TOTAL, draw, cues, meta: { TOTAL, music: [[0, 'intro'], [1.0, 'groove'], [3.0, 'calm'], [3.75, 'tension'], [5.5, 'hold'], [7.5, 'groove'], [8.5, 'resolve']] } });
