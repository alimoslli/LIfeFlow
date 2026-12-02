// The 10-second style example, v2 (after the creative review and the Flockmind chat's fact-check, FC2).
// 0-1.0    the day starts: napping birds on the default perch; a claude command card; Enter; the API bird appears in the
//          first spot (next to the home), hopping with its wings for 2.5 s, then at its laptop.
// 1.0-3.0  macro pan along the perch: Gemini CLI, Claude Code and Codex chats start (a card each); each new bird takes a
//          napping bird's place.
// 3.0-3.75 look away: he's writing in a doc; the perch is soft at the top edge.
// 3.75-5.5 the Codex chat needs him: its bird leaves the perch for the middle of the screen (a size bigger, wings
//          flapping, an orange "!", the red "Needs you" placard); the camera follows it to a hero close-up.
// 5.5-7.5  whip to the sign as it drops with the question; held to read.
// 7.5-8.5  one click on the sign: the sign rolls up and the Codex terminal comes to the front, its question bar centred.
// 8.5-10   Flockmind, alone, the perch line drawing under it.
// 120 BPM: every cut is on a beat (1.0, 3.0, 5.5, 7.5, 8.5); 3.0 -> 5.5 is one continuous move.
'use strict';
const TOTAL = 10;
const HOME = 'ufo', LEN = 240;           // the default perch (FC2: 240 pt, about 4 birds)
const GEO = homeGeo(HOME, LEN);
const spotX = (k) => GEO.slot(4, 3 - k); // spot 0 is next to the home
// Chats that ran this week, napping (eyes closed, a little "z", no label).
const NAPPERS = [{ id: 'data', kind: 'kiwi' }, { id: 'mobile', kind: 'bluejay' }, { id: 'infra', kind: 'crow' }];
// Chats that start working, in order; each takes the next spot after the working birds.
const CHATS = [
  { id: 'api', kind: 'cardinal', name: 'API', start: 0.62 },
  { id: 'web', kind: 'owl', name: 'Web', start: 1.47 },
  { id: 'docs', kind: 'robin', name: 'Docs', start: 2.12 },
  { id: 'mkt', kind: 'penguin', name: 'Marketing', c: '#3d5a80', start: 2.77 },
];
const MKT = CHATS[3];
const ASK = 'Which launch date should the posts use: Friday or Monday?';
const FLY = { from: 3.75, dur: 0.85, target: { x: 768, y: 433 } }; // to the middle of the screen, about 42% down (FC2)
const CLICK = 7.75, RAISE = 7.82;
const CUTS = [1.0, 3.0, 5.5, 7.5, 8.5];

// ---------------------------------------------------------------- windows
const DOC = ['# Launch notes', '', '## Waitlist', '- Email goes out Thursday', '- Posts on TikTok, Instagram and X', '', '## Open questions', '- Price page copy', '- Which screenshots for the store'];
const doc = {
  id: 'doc', x: 990, y: 296, w: 530, h: 420, title: 'launch-notes.md', depth: 1, openAt: -1,
  draw(win, ox, oy) {
    const T = NOW / 1000, X = win.x + ox + 24, Y = win.y + oy + 60;
    g.textBaseline = 'middle';
    DOC.forEach((l, i) => {
      const h1 = l.startsWith('# '), h2 = l.startsWith('## ');
      g.font = h1 ? SANS(20, 700) : h2 ? SANS(15, 700) : SANS(14, 400); g.fillStyle = h1 || h2 ? '#eef0f8' : '#aeb5cc';
      g.fillText(l.replace(/^#+ /, ''), sx(X), sy(Y + i * 26 + (h1 ? 0 : 6)));
    });
    const typed = '- Who records the voiceover?', n = Math.max(0, Math.min(typed.length, Math.floor((T - 2.9) * 16)));
    g.font = SANS(14, 400); g.fillStyle = '#e6e9f5'; const s = typed.slice(0, n), yy = sy(Y + DOC.length * 26 + 6);
    g.fillText(s, sx(X), yy); if (Math.floor(T * 2.4) % 2 === 0 || n < typed.length) { g.fillStyle = '#9fb4ff'; g.fillRect(sx(X) + g.measureText(s).width + P(1), yy - P(9), P(1.6), P(18)); }
  },
};
const WINS = {
  api: termWin('api', 60, 380, 500, 182, 'api — claude', -1, 0.96, [{ at: -1, segs: [p_('~/acme/api '), pr_('❯ '), tx_('claude "fix the sign-in loop"')] }]),
  web: termWin('web', 80, 590, 500, 170, 'web — gemini', -1, 0.95, [{ at: -1, segs: [p_('~/acme/web '), pr_('❯ '), tx_('gemini -i "test the cart"')] }]),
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
// Command cards: close-ups of each chat's terminal line as he starts it.
const CARDS = [
  ['api', 0.0, 'api — claude', [[' ❯ ', TC.prompt, 700], ['claude "fix the sign-in loop"', TC.txt]], 48],
  ['web', 1.1, 'web — gemini', [[' ❯ ', TC.prompt, 700], ['gemini -i "test the cart"', TC.txt]], 80],
  ['docs', 1.75, 'docs — claude', [[' ❯ ', TC.prompt, 700], ['claude "update the API guide"', TC.txt]], 90],
  ['mkt', 2.4, 'site — codex', [[' ❯ ', TC.prompt, 700], ['codex "draft launch posts"', TC.txt]], 80],
];

// ---------------------------------------------------------------- the flock
function flyPos(T) {
  const home = { x: spotX(3), y: PERCH_Y - 3 * HS }, k = clamp((T - FLY.from) / FLY.dur);
  const e = k >= 1 ? 1 : 1 - Math.pow(2, -10 * k) * Math.cos(k * 2.2); // ease-out-expo with a small overshoot that settles
  const bob = Math.sin((T - FLY.from) * 5.5) * 2.2 * seg(T, FLY.from + 0.6, FLY.from + 1.0); // it bobs gently
  return { x: lerp(home.x, FLY.target.x, e), y: lerp(home.y, FLY.target.y, e) - Math.sin(clamp(e) * Math.PI) * 40 + bob, k };
}
// Working birds sit first from the home outwards; napping birds fill up to about three quarters of the perch.
function flockAt(T) {
  const working = CHATS.filter((c) => T >= c.start && !(c === MKT && T >= FLY.from));
  const birds = working.map((c, k) => ({ ...c, slot: 3 - k, mood: T - c.start < 2.5 ? 'onit' : 'working', dt: c.start }));
  const room = Math.max(0, 3 - working.length - (T >= FLY.from ? 1 : 0));
  NAPPERS.slice(0, room).forEach((b, j) => birds.push({ ...b, slot: 3 - working.length - j, mood: 'asleep', dt: j * 0.8 }));
  return birds;
}
// The flying bird, a size bigger (48 x 60 pt), wings flapping, orange "!", with its red placard: on the hero layer.
function heroBird(T) {
  const Zh = cam.Z * HS, U2 = 2.4 * Zh, p = flyPos(T), cx = sx(p.x), fy = sy(p.y);
  const im = birdImage('penguin', 'needs', 0, 0, T, U2, [-1, -1, 30, 31]); if (!im) return;
  g.save(); g.imageSmoothingEnabled = false; g.drawImage(im, Math.round(cx - 14 * U2), Math.round(fy - 29 * U2)); g.restore();
  UI.set(g, Zh); UI.setBattery(null);
  const head = fy - 20.5 * U2; // the preview: head = box bottom - 52 of 60
  UI.label(cx, head - 6.7 * Zh, head, 'Marketing', 'Needs you', UI.LOOK[HOME], 'placard', 'needs', MKT.c);
}

// ---------------------------------------------------------------- the camera (a function of time, so moves follow the bird)
const HEROZ = 22 / 3; // the flying bird at 3 px per sprite unit x 22/3: its body 352 px wide
function camT(T) {
  if (T < 1.0) { const k = ease(seg(T, 0.45, 1.0)); return { Z: 8, cx: lerp(1462, spotX(0) + 8, k), cy: lerp(214, 206, k) }; }
  if (T < 3.0) { const k = (T - 1.0) / 2.0; return { Z: 8 * (1 + 0.04 * k), cx: lerp(spotX(0) + 10, spotX(3) - 4, k), cy: 206 }; }
  if (T < 5.5) {
    const look = { Z: 4 * (1 + 0.03 * seg(T, 3.0, 3.75)), cx: 1148, cy: 452 };
    if (T < FLY.from) return look;
    const p = flyPos(T), k = 1 - Math.pow(2, -8 * seg(T, FLY.from, FLY.from + 0.9));
    const Z = Math.exp(lerp(Math.log(look.Z), Math.log(HEROZ), k)), want = { cx: p.x, cy: p.y - 30 + (960 - 800) / Z };
    return { Z: Z * (1 + 0.035 * seg(T, 4.65, 5.5)), cx: lerp(look.cx, want.cx, k), cy: lerp(look.cy, want.cy, k) };
  }
  const SIGN = { Z: 3.7, cx: (GEO.x0W + GEO.x1W) / 2, cy: 305 };
  if (T < 7.5) { // whip along the perch line from the bird to the sign, then a slow push while it's read
    const from = { Z: HEROZ * 1.035, cx: FLY.target.x, cy: FLY.target.y - 30 + 160 / HEROZ };
    const k = ease(seg(T, 5.5, 5.74)), Z = Math.exp(lerp(Math.log(from.Z), Math.log(SIGN.Z), k)) * (1 + 0.03 * seg(T, 5.74, 7.5));
    return { Z, cx: lerp(from.cx, SIGN.cx, k), cy: lerp(from.cy, SIGN.cy, k) };
  }
  const TERMQ = { Z: 3.1, cx: 1176, cy: 690 };
  if (T < 8.5) { const k = ease(seg(T, 7.86, 8.2)); return { Z: Math.exp(lerp(Math.log(SIGN.Z * 1.03), Math.log(TERMQ.Z), k)), cx: lerp(SIGN.cx, TERMQ.cx, k), cy: lerp(SIGN.cy, TERMQ.cy, k) }; }
  return TERMQ;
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
  const needs = T >= FLY.from && T < CLICK, flying = T >= FLY.from;
  const raised = T >= RAISE, order = raised ? ORDER.filter((x) => x !== 'mkt') : ORDER;
  const back = () => {
    wallpaper(par);
    for (const id of order) windowFrame({ ...WINS[id], alpha: 1, scale: 1, active: id === (T < 3.0 ? 'mkt' : 'doc') }, par);
    menuBar(par, 'Terminal');
  };
  const front = () => {
    perchScene({ home: HOME, perchLen: LEN, working: T >= 0.62, needs, n: 4, birds: flockAt(T), sign: { roll: rollAt(T, 5.6, CLICK + 0.04), name: 'Marketing', c: MKT.c, text: ASK } });
    if (T >= 7.45 && T < 8.1) { const c0 = { x: GEO.x1W - 30, y: 420 }, c1 = { x: (GEO.x0W + GEO.x1W) / 2 + 40, y: 318 }, c = glide(T, 7.45, CLICK - 0.02, c0, c1); cursor(c.x, c.y, T >= CLICK ? seg(T, CLICK, CLICK + 0.4) : 0); }
  };
  const raisedWin = () => {
    if (!raised) return;
    const k = easeOut(seg(T, RAISE, RAISE + 0.35));
    g.save(); g.translate(0, (1 - k) * 40); windowFrame({ ...WINS.mkt, alpha: 1, scale: 0.96 + 0.04 * k, active: true, focus: 0.6 * k, depth: 1 }, par); g.restore();
  };
  let o;
  if (T < 3.0) o = { backBlur: 44, backDim: 0.55, glow: [{ x: W / 2, y: 900, r: 620, c: 'rgba(70,80,220,.25)' }] };
  else if (T < FLY.from) o = { backBlur: 0, frontBlur: 10, glow: [{ x: W / 2, y: 1000, r: 620, c: 'rgba(70,80,220,.16)' }] };
  else if (T < 5.5) { const d = 0.65 * seg(T, FLY.from, FLY.from + 0.25); o = { backBlur: 8 * d, backDim: d, frontDim: d, frontBlur: 4 * d, hero: () => heroBird(T), glow: [{ x: W / 2, y: 780, r: 600, c: `rgba(229,72,77,${0.24 * seg(T, FLY.from, FLY.from + 0.5)})` }] }; }
  else if (T < 7.5) o = { backBlur: 40, backDim: 0.6, glow: [{ x: W / 2, y: sy(300), r: 620, c: 'rgba(70,80,220,.25)' }], whip: T < 5.78, spot: { x: W / 2, y: sy(300), r: 640, a: 0.6 } };
  else { const d = 0.7 * seg(T, RAISE, RAISE + 0.3); o = { backBlur: 40 * (1 - seg(T, 7.86, 8.05)) + 6 * d, backDim: Math.max(0.6 * (1 - seg(T, 7.86, 8.05)), d), frontDim: d, hero: raisedWin, glow: [{ x: W / 2, y: 960, r: 600, c: 'rgba(255,180,84,.14)' }] }; }
  o.motion = motionAt(T); o.bloom = 0.3;
  composite(back, front, o);
  // command cards above the spot each new bird takes
  for (const [id, at, title, segs, rate] of CARDS) {
    const t = T - at, a = Math.min(seg(t, 0, 0.12), 1 - seg(t, 0.62, 0.74)); if (a <= 0) continue;
    termCard(W / 2, 300, title, segs, Math.floor(Math.max(0, t - 0.06) * rate), a, { caret: true, w: 920, font: 40 });
  }
  if (T >= 1.2 && T < 2.98) titleCard('Every chat gets a bird.', T - 1.2, 1.78);
  if (T >= 4.65 && T < 5.5) titleCard('It finds you.', T - 4.65, 0.85);
  if (T >= 8.05 && T < 8.5) titleCard('One click.', T - 8.05, 0.45, 84);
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
  typed(0.0, 26, 48); cue(0.6, 'enter'); cue(0.64, 'chirp', 'cardinal');
  cue(1.0, 'drop');
  typed(1.1, 22, 80); cue(1.45, 'enter'); cue(1.49, 'chirp', 'owl');
  typed(1.75, 26, 90); cue(2.1, 'enter'); cue(2.14, 'chirp', 'robin');
  typed(2.4, 22, 80); cue(2.75, 'enter'); cue(2.79, 'chirp', 'penguin');
  for (let k = 0; k < 9; k++) cue(2.96 + k / 16 + 0.02 * (k % 3), 'key');
  cue(3.5, 'dip'); cue(3.75, 'hit'); cue(3.78, 'flap', 'penguin'); cue(3.95, 'signature');
  cue(5.5, 'whip'); cue(5.6, 'roll'); cue(5.95, 'thud');
  cue(CLICK, 'tightclick'); cue(CLICK + 0.04, 'rollup'); cue(RAISE, 'rise'); cue(8.5, 'end');
}
makeFilm({ TOTAL, draw, cues, meta: { TOTAL, music: [[0, 'intro'], [1.0, 'groove'], [3.0, 'calm'], [3.75, 'tension'], [5.5, 'hold'], [7.5, 'groove'], [8.5, 'resolve']] } });
